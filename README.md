# Backend Engineer Code Test

A Node.js GraphQL API backed by the five JSON files in `data/`. The schema is in `schema.graphql`.

## Run locally

Use Node.js 20 or newer. From this directory, run

```sh
npm ci
npm test
npm start
```

The default endpoint is `http://localhost:4000/`. Use the submission token `backend-test-7c95f2bd` in the Authorization header. Set `API_TOKEN` or `PORT` before starting the server to override the defaults.

## Example request

```sh
curl http://localhost:4000/ \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer backend-test-7c95f2bd' \
  --data '{"query":"{ node(nodeId: \"6297172e70a0c165b989cd10\") { name parents { name } trigger { resourceTemplate { name } } actions { name } } }"}'
```

The returned node is “User's Email”. Its parent is “Sign up Webinar”, its trigger uses “Predefined Triggers”, and its action is “Send Email Action”.

## Data mapping

- Query a node by its `_id`. An omitted, null, or unknown ID returns null.
- `parentIds` exposes the stored composite IDs. `parents` resolves those IDs against each parent node’s `compositeId`.
- `actionIds` and `actions` combine `preActions`, `actions`, and `postActions` in that order. Missing lists remain null when all three are absent or null. Empty lists remain empty.
- `localeGroupId` comes from the source field `localeGroup`. JSON fields retain their nested structure.
- Two resource templates lack the required `createdAt`. For these records the API uses the timestamp encoded in the MongoDB ObjectId, expressed in milliseconds with one-second precision. Supplied timestamps retain their full precision.
