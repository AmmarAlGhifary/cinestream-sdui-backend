import type { VercelRequest, VercelResponse } from '@vercel/node';
import { buildUpdateRequiredScreen } from '../screens/updateRequiredScreen';
import { negotiateSchema, setSchemaHeaders } from './schemaNegotiation';

/**
 * Every screen route starts here. A client that cannot draw v2 is answered with
 * the update screen, before anything about its request is read.
 *
 * @returns whether the response has been sent.
 */
export function answeredOutdatedClient(req: VercelRequest, res: VercelResponse): boolean {
    const schema = negotiateSchema(req.headers);
    setSchemaHeaders(res, schema);

    if (schema === 2) {
        return false;
    }
    res.status(200).json(buildUpdateRequiredScreen());
    return true;
}
