import packageJson from '../package.json';
import { isMaintenanceMode } from '../src/config/maintenance';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { logger } from '../src/logging/logger';

export default withErrorHandling(
    { route: '/api/index', availableDuringMaintenance: true },
    (req, res) => {
        logger.info('Health check endpoint called', { url: req.url });
        res.status(200).json({
            status: "ok",
            message: "CineStream SDUI BFF is running!",
            version: packageJson.version,
            environment: process.env.VERCEL_ENV || "development",
            maintenance: isMaintenanceMode(),
            timestamp: new Date().toISOString(),
            endpoints: {
                home: "/api/home",
                movie_detail_screen: "/api/movie_detail_screen",
                movie_list_screen: "/api/movie_list_screen",
                search: "/api/search",
                account_screen: "/api/account_screen",
                playback: "/api/v1/playback/:mediaId"
            }
        });
    },
);
