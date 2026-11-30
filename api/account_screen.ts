import { flaggingInvalidSession, requireSessionId } from '../src/http/auth';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getAccountScreen } from '../src/usecases/getAccountScreen';

export default withErrorHandling({ route: '/api/account_screen' }, async (req, res) => {
    const sessionId = requireSessionId(req);

    const screen = await flaggingInvalidSession(() => getAccountScreen(sessionId));

    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).json(screen);
});
