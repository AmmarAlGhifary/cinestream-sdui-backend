import { answeredOutdatedClient } from '../src/http/screenFormat';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getHomeScreen } from '../src/usecases/getHomeScreen';

export default withErrorHandling({ route: '/api/home' }, async (req, res) => {
    if (answeredOutdatedClient(req, res)) {
        return;
    }

    res.status(200).json(await getHomeScreen());
});
