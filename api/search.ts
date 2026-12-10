import { parseSearchQuery } from '../src/http/params';
import { negotiateSchema, setSchemaHeaders } from '../src/http/schemaNegotiation';
import { withErrorHandling } from '../src/http/withErrorHandling';
import { getSearchScreen } from '../src/usecases/getSearchScreen';

export default withErrorHandling({ route: '/api/search' }, async (req, res) => {
    const query = parseSearchQuery(req.query.query);
    const schema = negotiateSchema(req.headers);

    setSchemaHeaders(res, schema);
    res.status(200).json(await getSearchScreen(query, schema));
});
