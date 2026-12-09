/**
 * Synthetic course pages for the page check (#38). Invented text, no real course content.
 *
 * PLANTED is a stand-in for the shared demo course page (#23, not built yet) with every barrier
 * from AC-E7.1 planted: an uncaptioned video, no section headings, instructions written as a
 * wall of text, and audio that plays by itself. It also has a timed-quiz notice.
 * Replace it with the real demo page once #23 lands.
 */
const filler = (n: number) =>
  Array.from({ length: n }, (_, i) => `Sentence ${i + 1} explains a small idea about planning a study week in calm, simple words.`).join(' ');

export const PLANTED = `
  <nav id="course-menu"><ul><li><a href="#">Home</a></li><li><a href="#">Grades</a></li></ul></nav>
  <main>
    <h1>Week 5: Study planning</h1>
    <audio src="welcome.mp3" autoplay></audio>
    <p>${filler(12)}</p>
    <video src="lecture-5.mp4" controls title="Lecture 5 recording"></video>
    <p>For this assignment you must write a reflection of 600 words about your own study week and submit it as a PDF before Friday at 17:00. Make sure you include a short plan for next week, a list of two things that went well and one thing you would change, and remember that late work loses ten marks per day unless you have an approved extension. Use the rubric on the course page to check your work, format your name and student number at the top, and upload the file through the Assignments tab, not by email.</p>
    <p>${filler(10)}</p>
    <p>This quiz is timed: you have 20 minutes once you start.</p>
  </main>`;

/** The same kinds of content, made without the barriers. Nothing should be reported. */
export const CLEAN = `
  <main>
    <h1>Week 5: Study planning</h1>
    <h2>Welcome</h2>
    <audio src="welcome.mp3" controls></audio>
    <video src="intro.mp4" autoplay muted loop><track kind="captions" src="intro.vtt" srclang="en"></video>
    <p>${filler(8)}</p>
    <h2>Lecture</h2>
    <video src="lecture-5.mp4" controls><track kind="captions" src="lecture-5.vtt" srclang="en"></video>
    <p>${filler(8)}</p>
    <h2>Assignment</h2>
    <p>Due Friday at 17:00. Submit one PDF.</p>
    <ol><li>Write 600 words about your study week.</li><li>Add a plan for next week.</li><li>Upload it in the Assignments tab.</li></ol>
  </main>`;
