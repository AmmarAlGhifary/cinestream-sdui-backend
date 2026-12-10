import { readSessionId } from '../src/http/auth';
import { parseContentId } from '../src/http/params';
import { negotiateSchema, setSchemaHeaders } from '../src/http/schemaNegotiation';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getMovieDetailScreen } from '../src/usecases/getMovieDetailScreen';
import { getTvDetailScreen } from '../src/usecases/getTvDetailScreen';

export default withErrorHandling({ route: '/api/movie_detail_screen' }, async (req, res) => {
    const schema = negotiateSchema(req.headers);
    setSchemaHeaders(res, schema);

    const content = parseContentId(req.query.movie_id);
    const sessionId = readSessionId(req);

    const { screen, sessionInvalid } = content.kind === "tv"
        ? await getTvDetailScreen(content.id, sessionId, schema)
        : await getMovieDetailScreen(content.id, sessionId, schema);

    // A response that depends on a user's session must not be cached.
    if (sessionId !== undefined) {
        res.setHeader("Cache-Control", "private, no-store");
    }
    if (sessionInvalid) {
        res.setHeader("X-Session-Invalid", "true");
    }
    res.status(200).json(screen);
});
