import { AppError } from '../src/errors/appError';
import { parseContentId } from '../src/http/params';
import { answeredOutdatedClient } from '../src/http/screenFormat';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getMovieListScreen, isListType } from '../src/usecases/getMovieListScreen';

export default withErrorHandling({ route: '/api/movie_list_screen' }, async (req, res) => {
    if (answeredOutdatedClient(req, res)) {
        return;
    }

    const listType = req.query.list_type;

    if (!isListType(listType)) {
        throw new AppError("INVALID_PARAMETER", { detail: `Unknown list type: ${listType}` });
    }

    // Only the "similar" list reads movie_id; the other lists ignore it.
    const content = listType === "similar" ? parseContentId(req.query.movie_id) : undefined;

    res.status(200).json(await getMovieListScreen(listType, content));
});
