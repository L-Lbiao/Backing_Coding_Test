const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { ApolloServer } = require('@apollo/server');
const { startStandaloneServer } = require('@apollo/server/standalone');
const { ApolloServerPluginLandingPageDisabled } = require('@apollo/server/plugin/disabled');
const { GraphQLError, GraphQLScalarType } = require('graphql');
const { GraphQLBigInt, GraphQLJSON } = require('graphql-scalars');

const nodes = require('./data/node.json');
function indexBy(rows, key = '_id') {
  return new Map(rows.filter(row => row[key] != null).map(row => [row[key], row]));
}
const nodesById = indexBy(nodes);
const nodesByCompositeId = indexBy(nodes, 'compositeId');
const actions = indexBy(require('./data/action.json'));
const triggers = indexBy(require('./data/trigger.json'));
const responses = indexBy(require('./data/response.json'));
const templates = indexBy(require('./data/resourceTemplate.json'));

function actionIds(node) {
  const lists = [node.preActions, node.actions, node.postActions].filter(Array.isArray);
  return lists.length ? lists.flat() : null;
}
function resolveList(ids, lookup) {
  return ids == null ? null : ids.map(id => lookup.get(id) ?? null);
}
const resourceTemplate = row => templates.get(row.resourceTemplateId);
const resolvers = {
  Long: new GraphQLScalarType({ ...GraphQLBigInt.toConfig(), name: 'Long' }),
  JSON: GraphQLJSON,
  Query: { node: (_, { nodeId }) => nodesById.get(nodeId) },
  NodeObject: {
    parentIds: node => node.parents,
    parents: node => resolveList(node.parents, nodesByCompositeId),
    triggerId: node => node.trigger,
    trigger: node => triggers.get(node.trigger),
    responseIds: node => node.responses,
    responses: node => resolveList(node.responses, responses),
    actionIds,
    actions: node => resolveList(actionIds(node), actions),
  },
  Trigger: { resourceTemplate },
  Action: { resourceTemplate },
  ResponseLocaleGroup: { localeGroupId: group => group.localeGroup },
  ResourceTemplate: {
    // For legacy templates, the ObjectId contains creation time to the second.
    createdAt: row => row.createdAt ?? parseInt(row._id.slice(0, 8), 16) * 1000,
  },
};

const defaultToken = 'backend-test-7c95f2bd';
async function start(port = 4000, token = process.env.API_TOKEN || defaultToken) {
  const server = new ApolloServer({
    typeDefs: readFileSync(join(__dirname, 'schema.graphql'), 'utf8'),
    resolvers,
    plugins: [ApolloServerPluginLandingPageDisabled()],
    includeStacktraceInErrorResponses: false,
  });
  const { url } = await startStandaloneServer(server, {
    listen: { port },
    context: async ({ req }) => {
      const match = /^Bearer +([^\s]+)$/i.exec(req.headers.authorization ?? '');
      if (match?.[1] !== token) {
        throw new GraphQLError('A valid bearer token is required.', {
          extensions: { code: 'UNAUTHENTICATED', http: { status: 401 } },
        });
      }
      return {};
    },
  });
  return { server, url };
}
if (require.main === module) {
  start(Number(process.env.PORT ?? 4000))
    .then(({ url }) => console.log('GraphQL endpoint:', url))
    .catch(error => { console.error(error); process.exitCode = 1; });
}
module.exports = { start };
