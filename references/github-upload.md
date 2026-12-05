# GitHub video delivery

Use this guide only after the user authorizes publication to a specific repository. Confirm the
final MP4, destination, and requested action. Uploading an attachment, editing a README, posting a
comment, creating an issue, and committing/pushing changes are separate actions; do only what the
user authorized. Do not create a public issue or comment merely to obtain a hosting URL.

## Browser upload

1. Open an appropriate editor or attachment control in the authorized repository. Confirm visibility
   before selecting the file: uploading may begin immediately, even before submitting a comment.
2. Select the final MP4 and wait for a successful upload and attachment URL. Do not use an issue URL
   or local path as if it were the video attachment.
3. If a README edit is authorized, place the returned attachment URL on its own line, with blank
   lines around it. Preview the actual target README; do not assume local Markdown preview proves
   GitHub playback.
4. Check remote playback if tools permit. Report the confirmed upload separately from playback
   verification, and label anything you could not check.

If browser upload is unavailable, deliver the local MP4 and these steps to the user. Ask them to
return the uploaded URL if a README update is still needed. Do not invent a URL or claim publication
based only on instructions you gave them.

## CLI attachment support

Check the installed command before using an attachment option:

```text
gh issue comment --help
```

Only use `--attach` if that help explicitly documents it; do not assume an installed `gh` version
supports attachment upload. If absent, use the browser route or ask the user to upload. For a version
that supports the option, and only for an authorized comment on an existing issue, follow its help.
For example, after replacing the repository, issue number, and file path:

```text
gh issue comment ISSUE_NUMBER --repo OWNER/REPO --body "Video preview" --attach "out/video-v1.mp4"
```

This posts a comment; it is not an upload-only operation. Check the required permissions rather than
requesting broader credentials by default. After success, obtain the attachment URL from the posted
comment and verify the requested delivery surface.

## Upload failures

Use the current upload error and GitHub documentation to determine size, file-type, and permission
limits; they can vary by account and change over time. Do not repeatedly retry an unauthorized action.

If size is the problem, render a separately named lower-bitrate copy with `--mbps`, inspect its
readability and audio, and retry only the authorized upload. Preserve the original. If the smaller
copy changes quality materially, tell the user before treating it as the final deliverable.

References:
- [GitHub attachments](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files)
- [Installed command reference](https://cli.github.com/manual/gh_issue_comment)

Consult current help/documentation when needed; links in this guide are not proof that an upload
feature or permission is available in the user's environment.
