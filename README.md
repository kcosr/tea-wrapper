# tea-wrapper

Restricted wrapper around the Gitea `tea` CLI intended for automation and agent workflows. It injects safe defaults, blocks destructive operations, and exposes only the commands needed for managing issues and pull requests.

## Why this wrapper
- Pre-applies `--login` (`TEA_LOGIN`, defaults to `tsagent`) and `--repo` (`REPO`) so scripts stay short and consistent.
- Limits the surface area of `tea` to non-destructive operations (no merge/close/delete).
- Accepts multi-line descriptions and comments from stdin for easy scripting.
- Works with an existing `tea` login/config while making the underlying command visible via `--debug`.

## Prerequisites
- `tea` installed and authenticated against your Gitea instance.
- Node.js 18+ to run `bin/tea-wrapper.js`.
- Optional: [Bun](https://bun.sh/) for producing the bundled `dist/tea-wrapper.js`.

## Quick start
```bash
# Use $REPO or pass --repo owner/name explicitly
./bin/tea-wrapper.js issue:list

# Create a well-formatted issue description from a heredoc file
cat <<'DESC' > /tmp/desc.md
## Summary
Found an intermittent timeout in CI.

## Steps
- ...
DESC
./bin/tea-wrapper.js issue:create --title "Investigate CI timeout" --description-file /tmp/desc.md

# Print the underlying tea command for debugging
./bin/tea-wrapper.js --debug pull:list --state all
```

## Defaults and behavior
- Location: `bin/tea-wrapper.js` (executable); bundled variant: `dist/tea-wrapper.js` after running `npm run build:bun`.
- Defaults applied automatically: `--login` (from `TEA_LOGIN`, default `tsagent`) and `--repo` (from `REPO`) when not provided.
- Comments and descriptions can be supplied via stdin when not given as arguments.
- Run from within the target repo for operations that touch the working tree (for example, `pull:checkout`); other commands rely on `--repo`/`$REPO`.
- `--debug` prints the exact `tea` command before execution.

## Command reference (safe subset)
### Issues
- `issue:list [--state open|all] [--labels L1,L2] [--assignee user]`
- `issue:view <id>` (includes comments)
- `issue:create --title T --description D [--description-file path] [--labels L1,L2] [--assignees u1,u2]`
- `issue:update <id> [--title T] [--description D|--description-file path] [--add-labels L1,L2] [--remove-labels L1,L2] [--add-assignees u1,u2]`
- `issue:comment <id> [message|stdin]`
- `issue:reopen <id>`

### Pull requests
- `pull:list [--state open|all]`
- `pull:view <id>` (includes comments)
- `pull:create --head branch [--base main] --title T --description D [--description-file path] [--labels L1,L2] [--assignees u1,u2]`
- `pull:comment <id> [message|stdin]`
- `pull:reopen <id>`
- `pull:checkout <id>`
- `pull:approve <id>` (will fail for your own PR per Gitea rules)

## Development
- Source lives in TypeScript under `src/`.
- Install deps and build the executable: `npm install && npm run build:ts` (writes to `bin/tea-wrapper.js`).
- Bundle for distribution (requires Bun): `npm run build:bun` → `dist/tea-wrapper.js` (shebang preserved).

## Sample AGENT.md instructions
Note: adjust CLI paths (for example, `{BOOTSTRAP_BIN}/tea-wrapper.js`) and the workflow steps below to match your environment and process.

### Tea wrapper basics
- CLI: `{BOOTSTRAP_BIN}/tea-wrapper.js` or `tea-wrapper` if in PATH.
- Defaults when missing: `--login` (`TEA_LOGIN`, default `tsagent`) and `--repo` (`$REPO` or `--repo owner/name`).
- Multi-line text: `--description-file <path>`; comments can also read from stdin.
- Debugging: add `--debug` to print the underlying `tea` command.
- Host: `https://gitea`.

### Workflow (explicit steps)
1) **Identify the issue ID**
   - If an issue ID is provided, use it: `tea-wrapper issue:view <id>` to confirm details, then keep working on that issue.
   - If no ID is provided, open a new issue for the user's request: `tea-wrapper issue:create --title "..." --description-file desc.md [--labels ...] [--assignees ...]`.
2) **Assign yourself**
   - Ensure the issue is assigned to you (even if it might already be): `tea-wrapper issue:update <id> --add-assignees <your-user>`
3) **Set status and branch**
   - Branch: `git checkout issue/<id>` if it exists, else `git checkout -b issue/<id>`.
4) **Implement and test**
   - Make code changes; update `VERSION` with `<id>` if the repo uses it.
   - Run the relevant tests/formatters for the repo (for Node/TypeScript projects, at minimum `npm install && npm run build` and capture the outcome in the PR description).
5) **Commit**
   ```bash
   git add <files>
   git commit -m "$(cat <<'EOF'
   Brief summary of changes

   Detailed description of implementation:
   - What was implemented/changed
   - How it was tested
   - Any important details about the solution

   The commit description should include specific details about:
   - Files created/modified
   - Testing performed
   - Implementation approach used
   - Any conventions followed

   Closes #<id>
   EOF
   )"
   ```
6) **Push**
   - `git push -u origin issue/<id>`
7) **Prepare the PR**
   - Create: `tea-wrapper pull:create --head issue/<id> --base main --title "..." --description "$(cat pr.md)" [--labels ...] [--assignees ...]` (include `Closes #<id>` in the description).
   - View/comment: `tea-wrapper pull:view <pr>`; `tea-wrapper pull:comment <pr> "text"` or pipe from stdin.
   - Checkout locally if needed: either `git checkout <branch>` directly, or (optionally) run `tea-wrapper pull:checkout <pr>` to fetch the PR and see the suggested branch, then follow up with `git checkout <branch>` to actually switch.
8) **Update the issue**
   - Adjust assignees or labels via `issue:update` as needed.
   - Add a final implementation summary comment that:
     - Briefly lists key changes.
     - Notes how testing was performed (and any environment‑related failures, if applicable).
     - References the PR number that implements the work.
9) **Leave PR open**
   - Do not merge; leave PRs for the user to handle.

### Command reference (safe subset)
#### Issues
- `issue:list [--state open|all] [--labels L1,L2] [--assignee user]`
- `issue:view <id>` (includes comments)
- `issue:create --title T --description D [--description-file path] [--labels L1,L2] [--assignees u1,u2]`
- `issue:update <id> [--title T] [--description D|--description-file path] [--add-labels L1,L2] [--remove-labels L1,L2] [--add-assignees u1,u2]`
- `issue:comment <id> [message|stdin]`
- `issue:reopen <id>`

#### Pull requests
- `pull:list [--state open|all]`
- `pull:view <id>` (includes comments)
- `pull:create --head branch [--base main] --title T --description D [--description-file path] [--labels L1,L2] [--assignees u1,u2]`
- `pull:comment <id> [message|stdin]`
- `pull:reopen <id>`
- `pull:checkout <id>` (fetches the PR and prints instructions; you still need to run `git checkout <branch>` yourself to switch branches)

## License
MIT
