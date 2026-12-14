# Stories in the student space

Status: approved 2026-12-14. Photos, reactions, reports, staff page, archive and private messages are built. Videos and comments come next.

## Why
Give students a reason to open the app every day: see what friends and the centre are doing now. Success after one month: at least 3 in 10 active students open stories each week, and stories appear most days without staff doing it all.

## Decisions by the owner
- Students post freely: a story is live at once, with no approval.
- Videos, comments and private messages are in the first version.
- No rules to accept before posting or writing.
- The author is told when someone reacts (once per person and story).
- Students keep an archive of their own stories.
- Private messages are built before videos and comments.

## What students get
- Bubbles at the top of the student home: "+" (my story), Biblio Squad, then students, newest first. Red ring = not seen yet.
- Full-screen viewer: 5 seconds a photo, tap for next or previous, hold to pause, swipe down or Escape to close.
- Posting: take or choose a photo, add a text (up to 120 characters), post. Live for 24 hours; the author can delete it earlier.
- Reactions: one of heart, fire, laugh, clap per person per story, which can be changed. The author sees the views and who reacted.
- Archive ("My stories"): the author alone finds their own stories there for one year, with the views and reactions, and can delete them.
- Report: one tap, with a reason (shows me, rude, other). "Hide this person's stories" is also available.

### Videos
- Up to 15 seconds, 100 MB before conversion. A longer one is refused with a clear message.
- The server converts each video to one format every phone plays (MP4, H.264, 720 px wide, about 3 MB), one at a time. The author sees "being prepared" until it is live. Conversion also removes the place and phone details.
- Videos start without sound; a tap turns it on. The next story loads only when it is close, to save mobile data.
- Needs a video converter (ffmpeg) on the server. If it is missing or fails, the author is told and photos still work.

### Comments
- Everyone who can see the story can read and write comments: text only, 200 characters, no links.
- The story's author can delete any comment on it and can turn comments off for a story. People can delete their own.
- Comments disappear with the story. The author gets one grouped notification, not one per comment.

### Private messages
- Text only, 1000 characters. No photos, videos or links that open by themselves.
- A conversation starts by replying to a story. The first message is a request: until the other person accepts, only that one message can be sent.
- Each student chooses who can write to them: everyone, or nobody. Blocking someone stops messages, comments and stories both ways, without telling them.
- The inbox has an unread count. Phone notifications say who wrote, never what.
- New messages appear within a few seconds while the chat is open (the app asks the server regularly; no new live connection service).
- Nobody can write as Biblio Squad or to it here: problems still go through the complaint page.

## What staff get
- A Stories page in the student space section: live and removed stories, who posted, views, reactions, reports (reported first).
- Post as Biblio Squad, with an optional button (book a room, snack bar, wheel, passes) and an optional notification to all students.
- Remove a story or a comment. Block a student from posting, commenting and messaging, separately (they can still watch).
- Three switches: students can post, comments, private messages. Each can be turned off alone, at once.
- Reports of stories, comments and messages in one list, with a count in the menu.
- Staff cannot read private messages. When a student reports a conversation, staff see only the reported message and the 10 before it, and each opening is written in the activity log.

## Safety rules, because nothing is approved first
- Only signed-in, active students see or open stories. Photos are stored outside the public folder and sent only through a signed-in address.
- "It shows me" hides the story at once. Other reasons hide it at 2 reports from different students. Staff get a notification, and can put it back or remove it.
- At most 5 stories per student in 24 hours, 10 comments in 10 minutes, and 5 new message requests a day.
- Comments: hidden at 2 reports from different students. A reported message blocks the sender for the person who reports it.
- The messages page says that a reported message can be read by staff, and so does the report panel.
- Photos are redrawn in the phone before sending (1080 px wide at most). This also drops the place and phone details hidden in the file. The server accepts only a JPEG of up to 5 MB (phones convert other photos before sending), reads it piece by piece, and strips those hidden details itself.
- First name and the initial of the last name are shown, never a phone number or full name.

## Keeping and deleting
- After 24 hours a story is no longer shown to students. Staff can look at it for 7 more days, or while a report is open. Its author keeps it in the archive for one year, or until they delete it. Stories of the centre, removed stories and comments are deleted after 7 days.
- Messages are deleted 90 days after they are sent. A message in an open report is kept until staff close it.
- Deleting a student account deletes their stories, comments and messages.

## Approaches
- A. Staff only: safest; depends on staff posting. Was recommended.
- B. Students with approval: lively; work for staff on each photo.
- C. Students freely: **chosen by the owner**. Most alive; its risk is handled by the safety rules above.

## Not in this version
Group chats, photos in messages, voice messages, calls, kept highlights, mentions, filters, points for posting (it would reward quantity).

## Data (needs a migration, applied only with the owner's go-ahead)
- Story: author (student, or the centre), file, text, optional button, created, ends, hidden, removed (when, by whom).
- StoryView: story + student (unique), seen at, reaction.
- Story also holds: photo or video, length, preparing / ready / failed, comments on or off.
- StoryComment: story, student, text, hidden, removed.
- Conversation: two students (unique pair), request accepted at, last message at, last read by each.
- Message: conversation, sender, text, sent at.
- SocialReport: story, comment or message + student (unique), reason, closed (when, by whom).
- StudentBlock: student + blocked student (unique). StoryMute: student + hidden student (unique).
- Student account: posting, commenting and messaging blocked; who can write to me.
- Settings: the three switches.

## Build order (one release, or three)
1. Stories with photos, reactions, reports and the staff page.
2. Archive and private messages.
3. Videos and comments.
Each step is tested and usable alone.

## Left to the builder
Exact look within the existing student-space style, in French, English and Arabic (right to left), light and dark.

## Checks
Limits, expiry, report hiding, access without sign-in, blocked students, message privacy (a third student and staff are refused) and real iPhone and Android video files tested on a temporary local database; screens checked at phone and laptop size.
