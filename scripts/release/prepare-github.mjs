/** Prepare an isolated upload directory from the last successful build report.
 * This command never creates a repository, pushes Git or publishes a release.
 */
import { readFile, mkdir, writeFile, copyFile, realpath } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join, basename, dirname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { validateEmptyInstall, validateBaseConfiguration } from './validate-public-data.mjs';
import { validateAndroidSignatureProof } from './android-artifact.mjs';
import { normalizeReleaseVersion } from './version.mjs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
function verifyEmptySoftwareZip(bytes) {
  let manifest, configuration;
  const entries = new Set();
  for (let offset = 0; offset + 30 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50;) {
    const flags = bytes.readUInt16LE(offset + 6),
      method = bytes.readUInt16LE(offset + 8);
    if (flags & 8 || ![0, 8].includes(method))
      throw new Error('软件ZIP编码不受支持，请用项目发布脚本重建');
    const size = bytes.readUInt32LE(offset + 18),
      nameSize = bytes.readUInt16LE(offset + 26),
      extraSize = bytes.readUInt16LE(offset + 28);
    const name = bytes.subarray(offset + 30, offset + 30 + nameSize).toString('utf8');
    const relative = name.split('/').slice(1).join('/');
    if (
      !relative ||
      relative.startsWith('/') ||
      relative.includes('\\') ||
      relative.split('/').includes('..') ||
      entries.has(relative)
    )
      throw new Error('软件ZIP路径无效');
    if (
      /^(?:data|resources\/server\/data)\//.test(relative) ||
      /(?:^|\/)native-seed\.json$|\.(?:sqlite(?:-[\w]+)?|sqlite3(?:-[\w]+)?|db)$/i.test(relative)
    )
      throw new Error('软件ZIP含题库或工作数据：' + relative);
    if (
      /(?:^|\/)(?:\.localtools|signing\.json|key\.properties)(?:\/|$)|\.(?:keystore|jks|p12|pfx)$/i.test(
        relative,
      )
    )
      throw new Error('软件ZIP含私有签名文件：' + relative);
    entries.add(relative);
    const start = offset + 30 + nameSize + extraSize;
    if (relative === 'release-manifest.json' || relative === 'config/defaults.json') {
      const compressed = bytes.subarray(start, start + size);
      const parsed = JSON.parse(
        (method === 8 ? inflateRawSync(compressed) : compressed).toString('utf8'),
      );
      if (relative === 'release-manifest.json') manifest = parsed;
      else configuration = parsed;
    }
    offset = start + size;
  }
  if (
    !manifest ||
    manifest.dataBoundary?.installation !== 'empty-install' ||
    manifest.dataBoundary?.includesQuestionData !== false ||
    ['questions', 'domains', 'categories', 'tags'].some((key) => manifest.counts?.[key] !== 0) ||
    !entries.has('config/defaults.json')
  )
    throw new Error('软件ZIP不是空题库基础配置版本，请重新打包');
  validateBaseConfiguration(configuration);
}
export async function prepareGithubRelease({
  root = resolve(import.meta.dirname, '../..'),
  output,
} = {}) {
  root = await realpath(root);
  const config = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  if (config.name !== 'noetic-atlas') throw new Error('项目名或版本无效');
  const version = normalizeReleaseVersion(config.version),
    artifactsRoot = join(root, 'artifacts'),
    releaseRoot = join(artifactsRoot, 'releases');
  const initialData = validateEmptyInstall();
  const report = JSON.parse(await readFile(join(releaseRoot, 'release-report.json'), 'utf8'));
  if (report.project !== config.name || report.version !== version)
    throw new Error('发布报告版本不匹配，请重新打包');
  if (report.checksSkipped || report.targets?.some((target) => target.status === 'failed'))
    throw new Error('发布报告含失败或跳过检查，请完成检查并重新打包');
  const destination = resolve(output || join(artifactsRoot, 'github', `v${version}`));
  if (!destination.startsWith(artifactsRoot + sep))
    throw new Error('待上传目录必须位于项目 artifacts 内');
  // Refuse stale files rather than silently carrying old assets into a release.
  if (existsSync(destination)) throw new Error('待上传目录已存在；请使用 --output 指定新的空目录');
  const canonicalArtifacts = await realpath(artifactsRoot);
  if (!canonicalArtifacts.startsWith(root + sep)) throw new Error('artifacts 目录链接越出项目');
  let ancestor = dirname(destination);
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  const canonicalAncestor = await realpath(ancestor);
  if (
    canonicalAncestor !== canonicalArtifacts &&
    !canonicalAncestor.startsWith(canonicalArtifacts + sep)
  )
    throw new Error('待上传目录链接越出 artifacts');
  const accepted = new Map([
    ...['source', 'runtime', 'windows-x64'].map((kind) => [
      `noetic-atlas-${version}-${kind}.zip`,
      `noetic-atlas-${version}-${kind}.zip`,
    ]),
    ['noetic-atlas-release.apk', `noetic-atlas-${version}-android.apk`],
    [`noetic-atlas-${version}-android.apk`, `noetic-atlas-${version}-android.apk`],
  ]);
  const files = [],
    excluded = [],
    names = new Set();
  let androidSigning;
  for (const artifact of report.artifacts || []) {
    const name = basename(artifact.file),
      targetName = accepted.get(name);
    if (!targetName) {
      if (/-(?:debug|release-unsigned)\.apk$/.test(name)) {
        excluded.push(name);
        continue;
      }
      throw new Error('发布报告出现非软件交付物：' + name);
    }
    if (names.has(targetName)) throw new Error('发布报告有重复交付物');
    const path = await realpath(resolve(releaseRoot, artifact.file));
    if (!path.startsWith(canonicalArtifacts + sep)) throw new Error('交付物路径越出 artifacts');
    if (
      !report.targets.some(
        (target) => target.status === 'built' && target.artifacts?.includes(artifact.file),
      )
    )
      throw new Error('交付物没有本次成功构建记录：' + name);
    const bytes = await readFile(path);
    if (bytes.length !== artifact.bytes || sha256(bytes) !== artifact.sha256)
      throw new Error('交付物摘要不匹配，请重新打包：' + name);
    if (name.endsWith('.apk')) {
      let proof;
      if (
        artifact.signingReport !== undefined &&
        artifact.signingReport !== 'android-signing-report.json'
      )
        throw new Error('正式 APK 的签名报告路径无效');
      try {
        proof = JSON.parse(
          await readFile(
            join(
              artifact.signingReport ? releaseRoot : artifactsRoot,
              'android-signing-report.json',
            ),
            'utf8',
          ),
        );
      } catch {
        throw new Error('正式 APK 缺少签名验证报告，请先执行 npm run android:signing:verify');
      }
      if (
        !report.targets.some(
          (target) =>
            target.target === 'android' &&
            target.signed === true &&
            target.installable === true &&
            target.artifacts?.includes(artifact.file),
        )
      )
        throw new Error('正式 APK 的签名验证记录不匹配，请重新构建并验证');
      const signature = validateAndroidSignatureProof(proof, artifact, name);
      androidSigning = { file: targetName, sha256: artifact.sha256, ...signature };
    }
    if (name.endsWith('.zip')) verifyEmptySoftwareZip(bytes);
    names.add(targetName);
    files.push({ path, file: targetName, bytes: bytes.length, sha256: artifact.sha256 });
  }
  if (!files.length) throw new Error('没有可上传的软件交付物');
  await mkdir(destination, { recursive: true });
  for (const file of files) {
    await copyFile(file.path, join(destination, file.file));
    if (sha256(await readFile(join(destination, file.file))) !== file.sha256)
      throw new Error('复制期间交付物发生变化，禁止上传此目录');
  }
  const release = {
    product: '认知星图',
    project: config.name,
    version,
    tag: `v${version}`,
    preparedAt: new Date().toISOString(),
    softwareOnly: true,
    installation: 'empty-install',
    bundledData: 'none',
    baseConfiguration: 'config/defaults.json',
    expandedContentIncluded: false,
    userConfigurationIncluded: false,
    initialData,
    files: files.map(({ path: _path, ...entry }) => entry),
    excluded,
    ...(androidSigning ? { androidSigning } : {}),
  };
  let changes = '';
  try {
    changes = (await readFile(join(root, 'docs', `版本说明-${version}.md`), 'utf8'))
      .replace(/^\uFEFF?# [^\r\n]*(?:\r?\n)+/, '')
      .trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  // Keep bilingual release notes as top-level sections. Plain text notes still
  // get a heading, and all download names come from verified artifacts.
  const section = changes && !changes.startsWith('## ') ? '## 本次更新\n\n' + changes : changes;
  const notes = `# 认知星图 ${version}

本地优先的通用学习平台，支持知识题库、组卷练习、考试、学习记录和 AI 辅助。

${version === '1.0' ? '本次为首个正式版本。后续小版本更新沿用学习数据，更新前请备份。\n\n' : ''}${section ? `${section}\n\n` : ''}## 下载 · Downloads

${files.map((file) => `- \`${file.file}\``).join('\n')}

## 第一次使用

软件首次启动为空题库，附带基础配置 \`config/defaults.json\`，AI 默认关闭。题库与软件分开发放，已有学习库无需重新导入题目。可在“知识总览 → 开始第一次学习”选择“导入题库包”或“自己建题”，审核通过后创建题集并开始练习。软件附件不含工作数据库、学习记录或个人配置。

Verify downloads against \`SHA256SUMS.txt\`. Extract the entire Windows ZIP and open \`noetic-atlas.exe\`. The Web runtime requires Node.js 24.13 or a later 24.x release. Run \`npm ci --omit=dev\` and \`npm start\` in the extracted runtime folder. Keep a backup outside the application before updating. Database migration exports omit AI keys.

## 备份、升级与恢复

在“系统配置 → 数据与迁移 → 迁移”选择“整个学习站”，导出 SQLite 迁移 ZIP 或原始数据库。配置随数据库保存，迁移副本会清除 AI 密钥，恢复后需重新填写。日常更新直接沿用原数据库和附件目录，勿用空库或新的基础配置覆盖个人数据。

- **Windows 免安装版**先备份并完全退出旧版，再将新版解压到独立目录，把旧版的整个 \`data/\` 复制到新版程序旁后启动。使用原始 \`.sqlite\` 恢复时，先退出目标程序并另存目标 \`data/\`，再把备份文件复制为 \`data/noetic-atlas.sqlite\`。
- **Web**先备份并停服，再让新版使用原数据库路径。
- **Android**先把备份保存到应用外，再用相同应用 ID、相同签名且更高版本号的 APK 覆盖安装，保留应用数据。需要恢复时可在迁移页选择 SQLite ZIP 或原始数据库；不要先卸载应用。

Windows 或 Web 回滚时，使用旧程序配合升级前的数据。详细步骤见仓库中的 \`docs/发布与部署.md\`。各附件 SHA256 见 \`SHA256SUMS.txt\`。

${excluded.length ? `本次未附 Android 调试包或未签名包（${excluded.map((name) => `\`${name}\``).join('、')}）。Android 正式安装包需完成签名。\n` : ''}`;
  await writeFile(join(destination, 'release-files.json'), JSON.stringify(release, null, 2) + '\n');
  await writeFile(
    join(destination, 'SHA256SUMS.txt'),
    files.map((file) => `${file.sha256}  ${file.file}`).join('\n') + '\n',
  );
  await writeFile(join(destination, 'RELEASE-NOTES.md'), notes);
  return { ...release, output: destination };
}

export async function main(args = process.argv.slice(2)) {
  let output;
  while (args.length) {
    const arg = args.shift();
    if (arg !== '--output' || !args.length || output)
      throw new Error('用法：npm run release:prepare -- [--output artifacts/github/目录]');
    output = resolve(args.shift());
  }
  const report = await prepareGithubRelease({ output });
  console.log(
    JSON.stringify(
      {
        version: report.version,
        output: report.output,
        files: report.files,
        excluded: report.excluded,
      },
      null,
      2,
    ),
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
