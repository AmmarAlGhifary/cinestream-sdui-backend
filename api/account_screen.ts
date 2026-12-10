import { flaggingInvalidSession, requireSessionId } from '../src/http/auth';
import { negotiateSchema, setSchemaHeaders } from '../src/http/schemaNegotiation';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getAccountScreen } from '../src/usecases/getAccountScreen';

export default withErrorHandling({ route: '/api/account_screen' }, async (req, res) => {
    const schema = negotiateSchema(req.headers);
    // Set first, so a 401 varies on the same headers.
    setSchemaHeaders(res, schema);

    const sessionId = requireSessionId(req);

    const screen = await flaggingInvalidSession(() => getAccountScreen(sessionId, schema));

    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).json(screen);
});
