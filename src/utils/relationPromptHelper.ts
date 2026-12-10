import type { CharacterProfile, CharacterRelationEdge } from '../types/models';

export function buildCharacterRelationsPromptSection(params: {
  character: CharacterProfile;
  allCharacters: CharacterProfile[];
  relations: CharacterRelationEdge[];
  activeGroupMemberIds?: string[];
}): string {
  const { character, allCharacters, relations, activeGroupMemberIds } = params;
  const charById = new Map<string, CharacterProfile>();
  for (const c of allCharacters) {
    charById.set(c.id, c);
  }

  const outgoing = relations.filter((r) => r.fromCharId === character.id);
  if (outgoing.length === 0) return '';

  const lines: string[] = [];
  for (const edge of outgoing) {
    const target = charById.get(edge.toCharId);
    if (!target) continue;
    const isPresentInGroup =
      Array.isArray(activeGroupMemberIds) && activeGroupMemberIds.includes(target.id);
    const callSeg = edge.callName ? `称呼对方为「${edge.callName}」` : '直接称呼名字';
    const labelSeg = edge.relationLabel || '相识';
    const attitudeSeg = edge.attitudeNote ? `态度与看法：${edge.attitudeNote}` : '';
    const presentTag = isPresentInGroup ? '（当前同在群聊中）' : '';
    lines.push(
      `- 对「${target.name}」${presentTag}：关系为「${labelSeg}」，${callSeg}（亲近度 ${edge.closeness}/100）${
        attitudeSeg ? `；${attitudeSeg}` : ''
      }`
    );
  }

  if (lines.length === 0) return '';
  return [
    `【角色人际关系网（${character.name} 对他人的单向认知、称呼与态度）】`,
    ...lines,
  ].join('\n');
}
