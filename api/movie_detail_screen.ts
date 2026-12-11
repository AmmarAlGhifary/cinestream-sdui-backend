import { readSessionId } from '../src/http/auth';
import { parseContentId } from '../src/http/params';
import { answeredOutdatedClient } from '../src/http/screenFormat';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getMovieDetailScreen } from '../src/usecases/getMovieDetailScreen';
import { getTvDetailScreen } from '../src/usecases/getTvDetailScreen';

export default withErrorHandling({ route: '/api/movie_detail_screen' }, async (req, res) => {
    if (answeredOutdatedClient(req, res)) {
        return;
    }

    const content = parseContentId(req.query.movie_id);
    const sessionId = readSessionId(req);

    const { screen, sessionInvalid } = content.kind === "tv"
        ? await getTvDetailScreen(content.id, sessionId)
        : await getMovieDetailScreen(content.id, sessionId);

    // A response that depends on a user's session must not be cached.
    if (sessionId !== undefined) {
        res.setHeader("Cache-Control", "private, no-store");
    }
    if (sessionInvalid) {
        res.setHeader("X-Session-Invalid", "true");
    }
    res.status(200).json(screen);
});
