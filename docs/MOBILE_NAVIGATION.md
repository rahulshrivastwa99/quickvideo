# App navigation

Three tabs at the bottom, no sidebar.

| Tab | Leads to |
| --- | --- |
| होम | New reel, unfinished reel, latest reels, credits |
| रील | Every reel |
| दुकान | Shop details, logo, credits, settings |

New reel: what to show, record or pick a video, photos, style, send. Then the reel's own screen follows its state: listening, check, making, ready, or failed.

- Signed-out people see only sign-in. New people without a shop see only the shop form.
- Back always goes one step back. Android's predictive back is on. While recording, back stops the recording first; while changing a finished reel, it returns to the reel.
- The back button and the step bar stay at the top while the page scrolls.
- Starting a new reel asks first when an unfinished one would be lost. A style picture on the empty home starts a reel in that style.
- People with more than one shop choose the shop on the first step.
- A notification opens `/reel/<id>`. The server checks that the reel belongs to the person.
- Links into the app use `quickvideo://`. Web links (App Links, Universal Links) are not set up; they need your domain.
