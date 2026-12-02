import { requireSessionId } from '../src/http/auth';
import { readJsonBody } from '../src/http/body';
import { parseBodyContentId, parseFavorite } from '../src/http/params';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { setContentFavorite } from '../src/usecases/setContentFavorite';

export default withErrorHandling({ route: '/api/favorite', methods: ['POST'] }, async (req, res) => {
    const sessionId = requireSessionId(req);
    const body = readJsonBody(req);
    const content = parseBodyContentId(body.movie_id);
    const favorite = parseFavorite(body.favorite);

    const result = await setContentFavorite(sessionId, content, favorite);

    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).json(result);
});
