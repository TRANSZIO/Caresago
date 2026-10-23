import fs from 'fs';
import path from 'path';
import { swaggerDocument } from '../docs/swagger';

const outputPath = path.resolve(__dirname, '../../../docs/swagger.json');
fs.writeFileSync(outputPath, JSON.stringify(swaggerDocument, null, 2), 'utf-8');
console.log(`[Swagger] OpenAPI 3.0 specification successfully exported to: ${outputPath}`);
