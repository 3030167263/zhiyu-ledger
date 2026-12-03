import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function downloadInBrowser(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export async function exportLedgerTextFile(filename: string, content: string, mimeType: string) {
  if (!Capacitor.isNativePlatform()) {
    downloadInBrowser(filename, content, mimeType);
    return 'downloaded' as const;
  }

  const result = await Filesystem.writeFile({
    path: `exports/${filename}`,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  });
  const { value: canShare } = await Share.canShare();
  if (!canShare) throw new Error('此设备没有可用的系统分享方式，无法保存导出文件。');
  await Share.share({
    title: '小账本导出',
    text: '由小账本生成的本地账本文件。',
    files: [result.uri],
    dialogTitle: '保存或分享小账本文件',
  });
  return 'shared' as const;
}
