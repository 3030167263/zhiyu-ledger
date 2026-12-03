import type {Transaction} from '../types';

export class EditConflict extends Error {
  constructor(public current: Transaction | undefined) {
    super(current ? '这笔账单已在其他窗口修改。' : '这笔账单已删除，不能保存。');
  }
}
export function checkEdit(current:Transaction|undefined, expected:number): asserts current is Transaction {
  if(!current || current.updatedAt !== expected) throw new EditConflict(current);
}
