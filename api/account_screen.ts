import { flaggingInvalidSession, requireSessionId } from '../src/http/auth';
import { answeredOutdatedClient } from '../src/http/screenFormat';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getAccountScreen } from '../src/usecases/getAccountScreen';

export default withErrorHandling({ route: '/api/account_screen' }, async (req, res) => {
    if (answeredOutdatedClient(req, res)) {
        return;
    }

    const sessionId = requireSessionId(req);

    const screen = await flaggingInvalidSession(() => getAccountScreen(sessionId));

    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).json(screen);
});
