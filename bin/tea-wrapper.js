#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const child_process_1 = require("child_process");
const promises_1 = require("fs/promises");
const DEFAULT_LOGIN = process.env.TEA_LOGIN ?? 'tsagent';
const DEFAULT_REPO = process.env.REPO ?? '';
function hasFlag(args, names) {
    return args.some((arg) => names.some((name) => arg === name || arg.startsWith(`${name}=`)));
}
function extractOption(args, names) {
    for (const name of names) {
        const eqIdx = args.findIndex((arg) => arg.startsWith(`${name}=`));
        if (eqIdx >= 0) {
            const [hit] = args.splice(eqIdx, 1);
            return hit.slice(name.length + 1);
        }
        const idx = args.indexOf(name);
        if (idx >= 0) {
            args.splice(idx, 1);
            const value = args[idx];
            if (value && !value.startsWith('-')) {
                args.splice(idx, 1);
                return value;
            }
            return undefined;
        }
    }
    return undefined;
}
function applyDefaults(args) {
    const next = [...args];
    if (!hasFlag(next, ['--login', '-l']) && DEFAULT_LOGIN)
        next.push('--login', DEFAULT_LOGIN);
    if (!hasFlag(next, ['--repo', '-r']) && DEFAULT_REPO)
        next.push('--repo', DEFAULT_REPO);
    return next;
}
async function runTea(rawArgs, { debug = false } = {}) {
    const args = applyDefaults(rawArgs);
    if (debug)
        process.stderr.write(`[tea-wrapper] tea ${args.join(' ')}\n`);
    await new Promise((resolve, reject) => {
        const child = (0, child_process_1.spawn)('tea', args, { stdio: 'inherit' });
        child.on('error', reject);
        child.on('exit', (code, signal) => {
            if (code === 0)
                return resolve();
            const reason = signal ? `signal ${signal}` : `code ${code ?? 'unknown'}`;
            reject(new Error(`tea exited with ${reason}`));
        });
    });
}
async function readFromStdin() {
    return new Promise((resolve, reject) => {
        let data = '';
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (chunk) => {
            data += chunk;
        });
        process.stdin.on('end', () => resolve(data.replace(/\r/g, '')));
        process.stdin.on('error', reject);
    });
}
async function messageArgOrStdin(arg, { allowEmpty = false } = {}) {
    if (arg && arg.length > 0)
        return arg;
    if (!process.stdin.isTTY) {
        const content = await readFromStdin();
        if (content.length === 0 && !allowEmpty)
            throw new Error('No message provided');
        return content;
    }
    if (allowEmpty)
        return '';
    throw new Error('No message provided');
}
async function resolveDescription({ description, descriptionFile, allowEmpty = false, }) {
    if (descriptionFile) {
        const content = await (0, promises_1.readFile)(descriptionFile, 'utf8');
        if (content.length === 0 && !allowEmpty)
            throw new Error('Description file is empty');
        return content;
    }
    if (description && description.length > 0)
        return description;
    if (!allowEmpty)
        throw new Error('Description is required');
    return '';
}
function usage() {
    const lines = [
        'tea-wrapper (restricted tea commands)',
        'Usage:',
        '  issue:list [--state open|all] [--labels L1,L2] [--assignee user]',
        '  issue:view <id>',
        '  issue:create --title T --description D [--description-file path] [--labels L1,L2] [--assignees u1,u2]',
        '  issue:update <id> [--title T] [--description D|--description-file path] [--add-labels L1,L2] [--remove-labels L1,L2] [--add-assignees u1,u2]',
        '  issue:comment <id> [message|stdin]',
        '  issue:reopen <id>',
        '  pull:list [--state open|all]',
        '  pull:view <id>',
        '  pull:create --head branch [--base main] --title T --description D [--description-file path] [--labels L1,L2] [--assignees u1,u2]',
        '  pull:comment <id> [message|stdin]',
        '  pull:reopen <id>',
        '  pull:checkout <id>',
        '  pull:approve <id>',
        'Options:',
        '  --debug                Show underlying tea command',
        'Env defaults:',
        '  TEA_LOGIN (defaults to tsagent), REPO for --repo when omitted.',
    ];
    process.stderr.write(`${lines.join('\n')}\n`);
}
async function main() {
    const argv = process.argv.slice(2);
    const debugIndex = argv.indexOf('--debug');
    const debug = debugIndex >= 0;
    if (debug)
        argv.splice(debugIndex, 1);
    const cmd = argv.shift();
    if (!cmd) {
        usage();
        process.exit(1);
    }
    try {
        switch (cmd) {
            case 'issue:list': {
                const state = extractOption(argv, ['--state']) || 'open';
                const labels = extractOption(argv, ['--labels']);
                const assignee = extractOption(argv, ['--assignee']);
                const args = ['issues', 'ls'];
                if (state && state !== 'open')
                    args.push('--state', state);
                if (labels)
                    args.push('--labels', labels);
                if (assignee)
                    args.push('--assignee', assignee);
                await runTea(args, { debug });
                break;
            }
            case 'issue:view': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Issue ID is required');
                await runTea(['issue', id, '--comments'], { debug });
                break;
            }
            case 'issue:create': {
                const title = extractOption(argv, ['--title']);
                const description = extractOption(argv, ['--description']);
                const descriptionFile = extractOption(argv, ['--description-file']);
                const labels = extractOption(argv, ['--labels']);
                const assignees = extractOption(argv, ['--assignees']);
                if (!title)
                    throw new Error('Title is required');
                const desc = await resolveDescription({ description, descriptionFile });
                const args = ['issue', 'create', '--title', title, '--description', desc];
                if (labels)
                    args.push('--labels', labels);
                if (assignees)
                    args.push('--assignees', assignees);
                await runTea(args, { debug });
                break;
            }
            case 'issue:update': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Issue ID is required');
                const title = extractOption(argv, ['--title']);
                const description = extractOption(argv, ['--description']);
                const descriptionFile = extractOption(argv, ['--description-file']);
                const addLabels = extractOption(argv, ['--add-labels']);
                const removeLabels = extractOption(argv, ['--remove-labels']);
                const addAssignees = extractOption(argv, ['--add-assignees']);
                const args = ['issues', 'edit', id];
                let changed = false;
                if (title) {
                    args.push('--title', title);
                    changed = true;
                }
                if (description || descriptionFile) {
                    const desc = await resolveDescription({ description, descriptionFile, allowEmpty: true });
                    args.push('--description', desc);
                    changed = true;
                }
                if (addLabels) {
                    args.push('--add-labels', addLabels);
                    changed = true;
                }
                if (removeLabels) {
                    args.push('--remove-labels', removeLabels);
                    changed = true;
                }
                if (addAssignees) {
                    args.push('--add-assignees', addAssignees);
                    changed = true;
                }
                if (!changed)
                    throw new Error('No fields provided to update');
                await runTea(args, { debug });
                break;
            }
            case 'issue:comment': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Issue ID is required');
                const argMsg = argv.shift();
                const body = await messageArgOrStdin(argMsg);
                await runTea(['comment', id, body], { debug });
                break;
            }
            case 'issue:reopen': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Issue ID is required');
                await runTea(['issues', 'reopen', id], { debug });
                break;
            }
            case 'pull:list': {
                const state = extractOption(argv, ['--state']) || 'open';
                const args = ['pulls', 'ls'];
                if (state && state !== 'open')
                    args.push('--state', state);
                await runTea(args, { debug });
                break;
            }
            case 'pull:view': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Pull request ID is required');
                await runTea(['pulls', id, '--comments'], { debug });
                break;
            }
            case 'pull:create': {
                const head = extractOption(argv, ['--head']);
                const base = extractOption(argv, ['--base']) || 'main';
                const title = extractOption(argv, ['--title']);
                const description = extractOption(argv, ['--description']);
                const descriptionFile = extractOption(argv, ['--description-file']);
                const labels = extractOption(argv, ['--labels']);
                const assignees = extractOption(argv, ['--assignees']);
                if (!head)
                    throw new Error('Head branch is required');
                if (!title)
                    throw new Error('Title is required');
                const desc = await resolveDescription({ description, descriptionFile });
                const args = ['pulls', 'create', '--head', head];
                if (base)
                    args.push('--base', base);
                args.push('--title', title, '--description', desc);
                if (labels)
                    args.push('--labels', labels);
                if (assignees)
                    args.push('--assignees', assignees);
                await runTea(args, { debug });
                break;
            }
            case 'pull:comment': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Pull request ID is required');
                const argMsg = argv.shift();
                const body = await messageArgOrStdin(argMsg);
                await runTea(['comment', id, body], { debug });
                break;
            }
            case 'pull:reopen': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Pull request ID is required');
                await runTea(['pulls', 'reopen', id], { debug });
                break;
            }
            case 'pull:checkout': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Pull request ID is required');
                await runTea(['pulls', 'checkout', id], { debug });
                break;
            }
            case 'pull:approve': {
                const id = argv.shift();
                if (!id)
                    throw new Error('Pull request ID is required');
                await runTea(['pulls', 'approve', id], { debug });
                break;
            }
            default:
                usage();
                process.exit(1);
        }
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`${message}\n`);
        process.exit(1);
    }
}
void main();
