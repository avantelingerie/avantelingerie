import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import routes from './routes/index.js';
import { errorMiddleware } from './middleware/error.js';
import { globalRateLimit } from './middleware/global-rate-limit.js';
import logger from './utils/logger.js';
import { BodyLimit } from './constants/common.js';

const app = express();

app.set('trust proxy', true);

process.on('uncaughtException', (error) => {
	logger.error('Uncaught exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
	logger.error('Unhandled rejection at:', promise, 'reason:', reason);
});

process.on('SIGINT', async () => {
	logger.info('Interrupted');
	process.exit(0);
});

process.on('SIGTERM', async () => {
	logger.info('SIGTERM signal received');
	try {
		const { dropTrackingScheduler } = await import('./services/drop/dropTrackingScheduler.js');
		dropTrackingScheduler.stop();
	} catch { /* ignore */ }
	try {
		const { drop2027CampaignService } = await import('./services/drop2027CampaignService.js');
		drop2027CampaignService.stop();
	} catch { /* ignore */ }
	try {
		const { mpReconciliationService } = await import('./services/mpReconciliationService.js');
		mpReconciliationService.stop();
	} catch { /* ignore */ }
	await new Promise(resolve => setTimeout(resolve, 3000));
	logger.info('Exiting');
	process.exit();
});

app.use(helmet());
app.use(cors({
	origin: process.env.CORS_ORIGIN,
	credentials: true,
}));
app.use(morgan('combined'));
app.use(globalRateLimit);
app.use(express.json({
	limit: BodyLimit,
	verify: (req, res, buf) => {
		req.rawBody = buf;
	}
}));
app.use(express.urlencoded({
	extended: true,
	limit: BodyLimit,
}));

app.use('/', routes());
app.use(errorMiddleware);
app.use((req, res) => {
	res.status(404).json({ error: 'Route not found' });
});

import { recoveryService } from './services/recoveryService.js';
import { drop2027CampaignService } from './services/drop2027CampaignService.js';
import { mpReconciliationService } from './services/mpReconciliationService.js';

const port = process.env.PORT || 3001;
app.listen(port, () => {
	logger.info(`🚀 API Server running on http://localhost:${port}`);
	recoveryService.start();
	drop2027CampaignService.start();
	mpReconciliationService.start();
});

export default app;
setTimeout(async () => {
    try {
        const pb = (await import('./utils/pocketbaseClient.js')).default;
        
        const email = process.env.PB_SUPERUSER_EMAIL || "admin@avantelingerie.com.br";
        const password = process.env.PB_SUPERUSER_PASSWORD || "Admin@123456";
        
        await pb.collection('_superusers').authWithPassword(email, password, { $autoCancel: false });
        
        await pb.collections.update('solicitacoes_revendedor', { updateRule: '@request.auth.collectionName = "usuarios"' });
        
        // Assegurar que a tabela products tem o campo NCM
        try {
            const productsCol = await pb.collections.getOne('products');
            const hasNcm = productsCol.fields.find(f => f.name === 'ncm');
            if (!hasNcm) {
                productsCol.fields.push({ name: 'ncm', type: 'text', required: false, options: { min: null, max: null, pattern: "" } });
                await pb.collections.update('products', productsCol);
                console.log("Campo NCM adicionado a colecao products com sucesso!");
            }
        } catch (e) {
            console.log("Erro ao checar/adicionar campo NCM:", e.message);
        }

        // Assegurar que users, solicitacoes_revendedor e pedidos possuem o campo opcional inscricao_estadual (IE para PJ/Bling)
        for (const colName of ['users', 'solicitacoes_revendedor', 'pedidos']) {
            try {
                const col = await pb.collections.getOne(colName);
                const hasIe = Array.isArray(col.fields) && col.fields.find(f => f.name === 'inscricao_estadual');
                if (!hasIe && Array.isArray(col.fields)) {
                    col.fields.push({ name: 'inscricao_estadual', type: 'text', required: false, options: { min: null, max: null, pattern: "" } });
                    await pb.collections.update(colName, col);
                    console.log(`Campo inscricao_estadual adicionado a colecao ${colName} com sucesso!`);
                }
            } catch (e) {
                console.log(`Erro ao checar/adicionar campo inscricao_estadual em ${colName}:`, e.message);
            }
        }
        
        console.log("SUCESSO: Banco destravado e BLINDADO!");

        // Scheduler de rastreio do Drop (DROP_ENABLED é checado a cada tick)
        const { dropTrackingScheduler } = await import('./services/drop/dropTrackingScheduler.js');
        dropTrackingScheduler.start(pb);
    } catch (e) {
        console.log("Erro na destrava:", e.message);
    }
}, 8000);