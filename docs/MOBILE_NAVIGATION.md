# App navigation

Three tabs at the bottom, no sidebar.

| Tab | Leads to |
| --- | --- |
| होम | New reel, unfinished reel, latest reels, credits |
| रील | Every reel |
| दुकान | Shop details, logo, credits, settings |

New reel: what to show, record or pick a video, photos, style, send. Then the reel's own screen follows its state: listening, check, making, ready, or failed.

- Signed-out people see only sign-in. New people without a shop see only the shop form.
- Back always goes one step back. Android's predictive back is on.
- A notification opens `/reel/<id>`. The server checks that the reel belongs to the person.
- Links into the app use `quickvideo://`. Web links (App Links, Universal Links) are not set up; they need your domain.
