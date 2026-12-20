# Noetic Atlas

[简体中文](../README.md) · **English** · [User guide](./User-guide.md) · [Releases](https://github.com/Yui100901/noetic-atlas/releases)

Noetic Atlas is a local-first study app for one person. Build a question bank, practice with study sets, and schedule reviews. It runs in a web browser, as a portable Windows app, and on Android. You can start with an empty library and use it offline without an AI account.

**English is available in version 1.2 and later.** Choose a compatible package from [Releases](https://github.com/Yui100901/noetic-atlas/releases) or [build from source](#run-from-source). See the [1.2 release notes](./版本说明-1.2.md#english) for the changes and upgrade instructions.

Select **EN** in the top bar or choose **Settings → General → Interface language**. The default is Simplified Chinese. The language is saved in the current database. Switching languages keeps your questions, answers, notes, custom categories and source materials in their original language.

## What you can do

- **Build a question bank.** Organize questions by subject, category and tag. Add single-select, multi-select, true/false, fill-in-the-blank and open-ended questions. Group several questions under one passage or use vocabulary and concept cards in both directions. Check for duplicates, approve imports and track reported issues.
- **Practice or take an exam.** Choose questions yourself, sample them with filters, or ask AI to recommend a set. Assign points, save drafts and review answers. Practice tracks active time. An exam uses a countdown and submits automatically when time runs out.
- **Plan reviews.** Follow daily recommendations, use focused review and schedule repetitions with FSRS. Set time budgets and weekly goals across subjects. Check your progress in Statistics.
- **Read and search.** Keep Markdown and PDF resources in the Library. Search indexed text, link questions to source passages, and add notes, images and formulas.
- **Use AI when you choose.** Request explanations, feedback on written answers, editing suggestions, approval checks, or questions based on a chapter. Follow progress, cancel or retry work, inspect failures and review token usage. You can set fallback models in priority order. Each provider you enable may receive the relevant request content.
- **Move or share your work.** Share content as ZIP packages. Use a full or subject-specific SQLite migration to move study history. Check data health and choose how much progress to reset.

The project uses TypeScript, React, Fastify, Kysely and SQLite. Windows uses Electron. Android uses Capacitor and SQLite WebAssembly. The app stores study data locally and listens on the loopback interface by default.

## Get started

Choose a program package from the release you want. Replace `<version>` with the version in its filename. Verify the download against the checksums provided with that release.

| Platform | Package | How to start |
| --- | --- | --- |
| Windows 10 or 11, x64 | `noetic-atlas-<version>-windows-x64.zip` | Extract the entire folder to a writable location and double-click `noetic-atlas.exe`. Node.js is included. Keep the adjacent `data/` folder when updating. |
| Android 7 or later | `noetic-atlas-<version>-android.apk` | Install the signed APK. To update in place, use the same application ID and signing certificate. Back up your database outside the app first. |
| Web server | `noetic-atlas-<version>-runtime.zip` | Install Node.js 24.13 or a later 24.x release, extract the archive, then run `npm ci --omit=dev` and `npm start` in the extracted directory. |
| Development | `noetic-atlas-<version>-source.zip` or a Git checkout | Follow the source instructions below. Use the current checkout for changes made since the last release. |

Program packages contain public defaults from `config/defaults.json`. New installations have no questions, personal settings or API credentials. AI starts disabled.

### Run from source

Use **Node.js 24.13 or a later 24.x release** with npm. Run these commands from the repository root.

```sh
npm ci
npm run build
npm start
```

- [Open the app](http://127.0.0.1:4317)
- [Explore the API](http://127.0.0.1:4317/api/docs/). Choose **English** in the top bar, or keep **Auto** to follow the app language.
- [View the English OpenAPI specification](http://127.0.0.1:4317/api/openapi.json?lang=en). Field names, enum values and defaults are the same in both languages.

On Windows, you can also double-click `启动学习站.cmd` in a source checkout. It reuses a successful build until its inputs change. For development with hot reload, run `npm run dev` and open [the development site](http://127.0.0.1:5173). Run `npm run check` and `npm test` to check the code and run the automated tests.

### Start studying

From **Overview**, import a content ZIP or write your first question. In **Question bank**, review and approve new questions. Create a study set, then choose **Start practice**. The [offline user guide](./User-guide.md#start-your-first-session) covers the full workflow.

## Optional content for version 1.2

The program and question banks are distributed separately. Version 1.2 uses the [v1.1 content packages](https://github.com/Yui100901/noetic-atlas/releases/tag/v1.1). You can keep an existing library when upgrading. The interface language does not change the language of the questions.

| Your situation | What to use |
| --- | --- |
| New installation, all available v1.1 content | `noetic-atlas-content-all-1.1.zip` contains 17,925 questions across 25 subjects, plus 89 archived study sets. |
| You already imported the three v1.0 packs for English, computer science and interdisciplinary topics | `noetic-atlas-content-update-1.1.zip` adds 3,577 questions and 53 study sets. |
| Updating the app while keeping your own question bank | Back up the database and update the program. You do not need a content package. |

In **Share & import**, select the ZIP directly. The full package includes the update. If you imported only some older packs, use the full package with duplicate detection enabled and review similar matches. Approve new questions after importing. Restore archived sets if needed. Content and attribution details are in [Content sources and licenses](./题库内容与来源.md) (Chinese).

### Back up and update

Export a complete SQLite backup under **Settings → Data & migration**. Keep it outside the application folder. Stop the old version before updating. On Windows, copy the entire `data/` folder next to the new executable. Check your questions, attempts, notes and review progress before removing the previous installation. Keep the original backup for rollback.

A database migration can include personal history, even when you select one subject. Use content packages to share questions with other people. See [Back up, update and restore](./User-guide.md#back-up-update-and-restore).

## Build and release

Use any of the three entry points. Run the script without arguments for an interactive prompt, or specify a target and a version.

| Shell | Interactive | Example |
| --- | --- | --- |
| Command Prompt | `release.cmd` | `.\release.cmd web --version 1.2` |
| PowerShell | `.\release.ps1` | `.\release.ps1 windows --version 1.2` |
| Bash | `sh ./release.sh` | `sh ./release.sh web --version 1.2` |

Targets are `all`, `windows`, `web`, `android`, `docker`, `source` and `clean`. Versions accept both `x.y` and `x.y.z`. To build all program targets and print the Docker command without running it, use the following command on a machine with the required toolchains.

```sh
npm run release -- all --version 1.2 --docker-command-only
```

Android release builds need JDK 21, the Android SDK and release signing credentials. Preserve the original key for future updates. The Docker command-only option does not build or verify an image.

Program packages go to `artifacts/releases/`. For uploads, use the `uploadDirectory` recorded in the current `release-report.json`. The scripts do not commit, tag or publish a GitHub release.

Export content separately with `npm run content:domains`. The default destination is `artifacts/domain-packs/v<version>/`. Preview cleanup with `npm run release -- clean --dry-run`. Keep working databases, personal configuration, signing keys and generated packages out of Git.

## Documentation

The [English user guide](./User-guide.md) covers everyday use, [content packages](./User-guide.md#package-format), AI assistance, backups and troubleshooting. Most of the technical references below are in Chinese.

| Topic | Links |
| --- | --- |
| Installation and publishing | [Build and deployment](./发布与部署.md) · [Android signing](./发布与部署.md#android-构建与签名) · [Updating and rolling back](./发布与部署.md#新版发布升级与回滚) |
| Content | [Sources and licenses](./题库内容与来源.md) · [Package format](./数据包格式.md) · [Question fields and quality rules](./题目字段与质量规则.md) |
| Development | [Development and maintenance](./开发与维护.md) · [Project structure](./项目结构.md) · [Scripts](./脚本与维护工具.md) · [API contract](./API-CONTRACT.md) |
| Testing | [Testing and acceptance](./测试与验收.md) · [Acceptance records](./验收记录.md) |
| Releases and plans | [1.2 release notes in English](./版本说明-1.2.md#english) · [1.1 release notes](./版本说明-1.1.md) · [1.0 release checklist](./1.0发布清单.md) · [Maintenance plans](./后续扩展规划.md) · [History](./history/README.md) |

See the [documentation index](./README.md) for additional references. Third-party software assets and shared content retain their respective licenses and notices.
