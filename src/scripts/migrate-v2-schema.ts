import { connectDB, disconnectDB } from '../db/connection.js';
import type { ForwardAuthMode, ForwardProtocol, ForwardVariant, ModelTarget } from '../types.js';

function inferVariant(model: any, protocol: ForwardProtocol): ForwardVariant {
  if (model.type === 'embedding') return 'embeddings';
  if (model.type === 'rerank') return 'rerank';
  if (model.type === 'responses') return 'responses';
  if (model.type === 'image') {
    return model.api_url_path?.includes('/edits') ? 'image-edits' : 'image-generations';
  }
  if (protocol === 'google') {
    return model.api_url_path?.includes('streamGenerateContent')
      ? 'stream-generate-content'
      : 'generate-content';
  }
  if (protocol === 'anthropic') return 'messages';
  if (model.api_url_path?.includes('/responses')) return 'responses';
  if (model.api_url_path?.includes('/embeddings')) return 'embeddings';
  if (model.api_url_path?.includes('/rerank')) return 'rerank';
  return 'chat-completions';
}

function inferAuthMode(model: any, protocol: ForwardProtocol): ForwardAuthMode | undefined {
  if (model.authMode) return model.authMode;
  if (protocol === 'google') {
    if (model.api_url_path?.includes('key=')) return 'query';
    return 'header';
  }
  return undefined;
}

async function migrateV2Schema() {
  const db = await connectDB();
  const modelsCol = db.collection('models');
  const providersCol = db.collection('providers');
  const settingsCol = db.collection('settings');

  // Build provider map for protocol inheritance
  const providers = await providersCol.find({}).toArray();
  const providerMap = new Map<string, any>();
  for (const p of providers) {
    if (p.id) providerMap.set(p.id, p);
  }

  const models = await modelsCol.find({}).toArray();
  let migratedModels = 0;

  for (const model of models) {
    const provider = model.providerId ? providerMap.get(model.providerId) : undefined;
    const protocol: ForwardProtocol = model.api_type || provider?.api_type || 'openai';
    const authMode = inferAuthMode(model, protocol);

    const hasTargets = Array.isArray(model.targets) && model.targets.length > 0;
    const nextTargets: ModelTarget[] = hasTargets
      ? model.targets.map((t: ModelTarget) => ({
          ...t,
          authMode: t.authMode || (t.protocol === 'google' ? 'header' : undefined),
        }))
      : [
          {
            id: 'default',
            protocol,
            variant: inferVariant(model, protocol),
            model: model.forwardModelName || model.id,
            path: model.api_url_path || undefined,
            streamPath: model.api_url_path_2 || undefined,
            providerId: model.providerId || undefined,
            nodeId: model.nodeId || undefined,
            authMode,
            enabled: true,
            priority: 0,
          },
        ];

    const needsUpdate =
      !hasTargets ||
      (protocol === 'google' && !model.authMode) ||
      nextTargets.some((t, i) => t.authMode !== model.targets?.[i]?.authMode);

    if (needsUpdate) {
      await modelsCol.updateOne(
        { _id: model._id },
        {
          $set: {
            targets: nextTargets,
            ...(authMode ? { authMode } : {}),
            updatedAt: new Date(),
          },
        },
      );
      migratedModels++;
    }
  }

  // Migrate settings: emailjs -> resend
  const settingsDocs = await settingsCol.find({}).toArray();
  let migratedSettings = 0;
  for (const doc of settingsDocs) {
    if (doc.emailjs && !doc.resend) {
      await settingsCol.updateOne(
        { _id: doc._id },
        {
          $set: {
            resend: {
              from: process.env.EMAIL_FROM || 'noreply@example.com',
              accountFrom: process.env.EMAIL_ACCOUNT_FROM || 'account@example.com',
            },
          },
          $unset: { emailjs: '' },
        },
      );
      migratedSettings++;
    }
  }

  console.log(`[migrate-v2-schema] Done. Models updated: ${migratedModels}/${models.length}, Settings updated: ${migratedSettings}`);
  await disconnectDB();
}

migrateV2Schema().catch(async (error) => {
  console.error('[migrate-v2-schema] Failed:', error);
  await disconnectDB();
  process.exitCode = 1;
});
