import { negotiateSchema, setSchemaHeaders } from '../src/http/schemaNegotiation';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getHomeScreen } from '../src/usecases/getHomeScreen';

export default withErrorHandling({ route: '/api/home' }, async (req, res) => {
    const schema = negotiateSchema(req.headers);

    setSchemaHeaders(res, schema);
    res.status(200).json(await getHomeScreen(schema));
});
