import type { VercelRequest, VercelResponse } from '@vercel/node';
import { withErrorHandling } from '../../src/http/withErrorHandling';
import { resolveTestMode, playbackCacheControl } from '../../src/playback/testMode';
import { parseLang, parseMediaId, parseNetwork } from '../../src/playback/validators';
import { getPlaybackSession } from '../../src/usecases/getPlaybackSession';

const playback = withErrorHandling({ route: '/api/v1/playback' }, async (req, res) => {
    const media = parseMediaId(req.query.mediaId);
    const testMode = resolveTestMode(req);

    const { session, degraded } = await getPlaybackSession({
        ...media,
        network: parseNetwork(req.query.network),
        lang: parseLang(req.query.lang),
        testMode,
    });

    // A fallback answer is not cached, so a brief TMDB failure doesn't outlast itself.
    res.setHeader("Cache-Control", degraded ? "no-store" : playbackCacheControl(testMode));
    res.status(200).json(session);
});

export default function handler(req: VercelRequest, res: VercelResponse) {
    // Set outside the wrapper so every response has it, errors included: the
    // debug header changes the answer, so a cache must keep the two apart.
    res.setHeader("Vary", "X-CineStream-Debug");
    return playback(req, res);
}
