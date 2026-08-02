import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { audienceRouter } from './modules/audience/audience.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { billingRouter } from './modules/billing/billing.routes.js';
import { eventsRouter } from './modules/events/events.routes.js';
import { livekitConfigsRouter } from './modules/livekitConfigs/livekitConfigs.routes.js';
import { organizationsRouter } from './modules/organizations/organizations.routes.js';
import { roomsRouter } from './modules/rooms/rooms.routes.js';
import { tenantRouter } from './modules/tenant/tenant.routes.js';
import { translatorRouter } from './modules/translator/translator.routes.js';

export const app = express();

app.use(cors({ origin: env.webOrigin, credentials: true }));
app.use(express.json());
app.use(requestLogger);

app.get('/health', (_req, res) => res.status(200).json({ status: 'ok' }));

app.use('/api/auth', authRouter);
app.use('/api/organizations', organizationsRouter);
app.use('/api/livekit-configs', livekitConfigsRouter);
app.use('/api/tenant', tenantRouter);
app.use('/api/events', eventsRouter);
app.use('/api/rooms', roomsRouter);
app.use('/api/translator', translatorRouter);
app.use('/api/audience', audienceRouter);
app.use('/api/billing', billingRouter);

app.use(errorHandler);
