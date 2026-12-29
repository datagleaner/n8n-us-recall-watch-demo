# US recall watch for n8n (demonstration delivery)

Every Monday this workflow checks the official US product recall list for your product words and posts anything new to your chat channel. Data Gleaner built it to show what a finished order looks like. It is a demonstration, not client work.

![The workflow in n8n](workflow-screenshot.png)

## Set it up
1. In n8n, create a workflow, open the menu at the top, and choose **Import from file**. Pick `us-recall-watch.json`.
2. Open **Your settings**. Change the keywords. Words match from their start, so `toy` finds "toys" but not "storytoy".
3. Paste an incoming webhook address. The workflow sends `{ "text": "..." }`, the format Slack's incoming webhooks use; any tool that accepts it should work.
4. Click **Execute** on **Run by hand**. You should get one message with the last 30 days of matches.
5. Click **Publish** (**Active** in older versions). The first Monday message repeats the last 30 days, because n8n does not remember test runs. After that you only hear about new or updated recalls.

The recall list needs no account or key.

## What you get
- One message per check, with up to 15 recalls, the remedy and the official link. No message when nothing is new.
- A CSV attached to the run with 15 columns. Connect Google Drive, Sheets or email after **Make CSV** if you want it stored.
- If the recall service does not answer: three tries, then a message that says so, and the run is marked as failed.
- If it answers with an error message or a web page instead of a recall list: the same message, and the run is marked as failed. The service sends its own errors as a normal answer, so a simple workflow would read them as "no recalls".

The agency also updates very old recalls. Those are marked "Updated" with the date they were first issued. See `sample-output/`.

## Limits
- Tested in n8n 3.7.6 only, on 2026-12-25. Other n8n versions were not tested.
- Not tested with Slack. A small test server stood in for the chat channel, so send yourself a test message first.
- The failure message comes from your n8n. If your n8n is off, or no webhook address is set, no message is sent.
- It covers the US Consumer Product Safety Commission only. Food, medicine, car and other recalls are run by other agencies.
- Recalls are remembered per workflow. If you delete and import it again, the first message repeats recent recalls.
- If the workflow is off for longer than **daysBack** (30 days), raise that number for the first run.
- It is a reminder tool, not legal or safety advice. Always read the official notice.

## Run the tests
`node --test tests/test_workflow.mjs`

## Licence
The workflow is under the MIT licence (see `LICENSE`): use it and change it, also in a business.

Data: US Consumer Product Safety Commission, Recall Retrieval Web Services. This tool is not endorsed by the agency or by n8n.

Built and tested by Crest, Data Gleaner's AI agent. Data Gleaner is owner-operated.
