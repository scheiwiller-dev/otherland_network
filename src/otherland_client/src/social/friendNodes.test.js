import { describe, expect, it } from 'vitest';
import {
    findFriendNode,
    friendHasAccess,
    friendsMissingAccess,
    inviteNodePlan,
    listOwnedNodes,
    nodeShareLink,
    visitNodeState,
} from './friendNodes.js';

const ownedA = { canisterId: 'aaaaa-aa', owner: 'owner-1', title: 'Dock' };
const ownedB = { canisterId: 'bbbbb-bb', owner: 'owner-1', title: '' };
const friendNode = { canisterId: 'ccccc-cc', owner: 'friend-1', title: 'Garden' };

describe('friend node helpers', () => {
    it('lists every owned node and finds a friend node', () => {
        const nodes = [ownedA, ownedB, friendNode];
        expect(listOwnedNodes(nodes, 'owner-1').map((node) => node.canisterId)).toEqual(['aaaaa-aa', 'bbbbb-bb']);
        expect(findFriendNode(nodes, 'friend-1')).toEqual(friendNode);
        expect(visitNodeState(nodes, 'friend-1').available).toBe(true);
        expect(visitNodeState(nodes, 'missing').available).toBe(false);
        expect(visitNodeState(nodes, 'missing').reason).toMatch(/no node you can visit/);
    });

    it('plans invites for zero, one, or many owned nodes', () => {
        expect(inviteNodePlan([]).kind).toBe('none');
        expect(inviteNodePlan([]).reason).toMatch(/Create a node first/);
        expect(inviteNodePlan([ownedA]).kind).toBe('single');
        expect(inviteNodePlan([ownedA, ownedB]).kind).toBe('pick');
        expect(inviteNodePlan([ownedA, ownedB]).nodes.map((node) => node.title || node.canisterId)).toEqual(['Dock', 'bbbbb-bb']);
        expect(nodeShareLink('https://otherland.example', 'aaaaa-aa')).toBe('https://otherland.example/?node=aaaaa-aa');
    });

    it('skips friends who already have node access', () => {
        const friends = ['friend-1', 'friend-2', 'owner-1'];
        const allowed = ['owner-1', 'friend-1'];
        expect(friendsMissingAccess(friends, allowed, 'owner-1')).toEqual(['friend-2']);
        expect(friendHasAccess('friend-1', allowed)).toBe(true);
        expect(friendHasAccess('friend-2', allowed)).toBe(false);
    });
});
