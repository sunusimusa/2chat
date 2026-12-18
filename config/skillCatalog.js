module.exports = Object.freeze([
  {
    id: "graphic-design",
    title: "Graphic Design",
    category: "Creative",
    level: "beginner",
    duration: "3–4 weeks",
    device: "Phone or computer",
    summary: "Learn visual communication and create useful designs for real briefs.",
    outcomes: ["Understand layout, colour and typography", "Create social media designs", "Build a small design portfolio"],
    modules: [
      { id: "gd-1", title: "Design foundations", lessons: [{ id: "gd-1-1", title: "Visual hierarchy and layout", objective: "Arrange information so people can understand it quickly.", resourceUrl: "https://www.canva.com/designschool/" }, { id: "gd-1-2", title: "Colour and typography", objective: "Choose readable type and consistent colours.", resourceUrl: "https://www.canva.com/designschool/" }], tasks: [{ id: "gd-t1", title: "Create a simple event flyer", brief: "Design a clear flyer with a headline, date, venue and contact details." }] },
      { id: "gd-2", title: "Social media design", lessons: [{ id: "gd-2-1", title: "Design for social formats", objective: "Adapt a design to square and vertical layouts.", resourceUrl: "https://www.canva.com/designschool/" }], tasks: [{ id: "gd-t2", title: "Create a three-post campaign", brief: "Make three visually consistent posts for one small business." }] },
      { id: "gd-3", title: "Portfolio basics", lessons: [{ id: "gd-3-1", title: "Presenting your work", objective: "Explain the brief, decisions and final result.", resourceUrl: "https://www.behance.net/" }], tasks: [{ id: "gd-t3", title: "Publish one case study", brief: "Show the brief, your design and what you would improve." }] }
    ]
  },
  {
    id: "short-video-editing",
    title: "Short-form Video Editing",
    category: "Creative",
    level: "beginner",
    duration: "2–4 weeks",
    device: "Phone or computer",
    summary: "Edit clear, engaging vertical videos for creators and small businesses.",
    outcomes: ["Trim and sequence clips", "Add captions and clean audio", "Export vertical videos"],
    modules: [
      { id: "ve-1", title: "Editing fundamentals", lessons: [{ id: "ve-1-1", title: "Timeline, cuts and pacing", objective: "Build a coherent short video from raw clips.", resourceUrl: "https://www.blackmagicdesign.com/products/davinciresolve/training" }], tasks: [{ id: "ve-t1", title: "Edit a 20-second story", brief: "Create a beginning, middle and end using supplied or self-recorded clips." }] },
      { id: "ve-2", title: "Captions and sound", lessons: [{ id: "ve-2-1", title: "Readable captions and clean audio", objective: "Make dialogue understandable with captions and balanced sound.", resourceUrl: "https://www.capcut.com/" }], tasks: [{ id: "ve-t2", title: "Add captions and sound", brief: "Caption a short clip and check readability on a phone." }] },
      { id: "ve-3", title: "Client-ready delivery", lessons: [{ id: "ve-3-1", title: "Export and handoff", objective: "Export a vertical video and explain delivery settings.", resourceUrl: "https://www.blackmagicdesign.com/products/davinciresolve/training" }], tasks: [{ id: "ve-t3", title: "Prepare a sample edit", brief: "Publish a sample edit with a short note describing your role." }] }
    ]
  },
  {
    id: "content-writing",
    title: "Content Writing",
    category: "Writing",
    level: "beginner",
    duration: "2–3 weeks",
    device: "Phone or computer",
    summary: "Write useful, clear copy for social posts, product descriptions and articles.",
    outcomes: ["Identify audience and purpose", "Write concise copy", "Edit for clarity and accuracy"],
    modules: [
      { id: "cw-1", title: "Writing clearly", lessons: [{ id: "cw-1-1", title: "Audience, purpose and structure", objective: "Plan writing around one reader and one goal.", resourceUrl: "https://owl.purdue.edu/" }], tasks: [{ id: "cw-t1", title: "Write a useful social post", brief: "Write a short post that answers a real audience question." }] },
      { id: "cw-2", title: "Business copy", lessons: [{ id: "cw-2-1", title: "Product descriptions", objective: "Describe benefits accurately without unsupported claims.", resourceUrl: "https://owl.purdue.edu/" }], tasks: [{ id: "cw-t2", title: "Write a product description", brief: "Write a factual product description with features and limitations." }] },
      { id: "cw-3", title: "Editing and portfolio", lessons: [{ id: "cw-3-1", title: "Proofreading and revision", objective: "Improve accuracy, flow and readability.", resourceUrl: "https://owl.purdue.edu/" }], tasks: [{ id: "cw-t3", title: "Create a writing sample", brief: "Publish a before-and-after writing sample and explain your edits." }] }
    ]
  },
  {
    id: "virtual-assistance",
    title: "Virtual Assistance",
    category: "Business support",
    level: "beginner",
    duration: "3 weeks",
    device: "Phone or computer",
    summary: "Learn practical remote support tasks, communication and reliable workflows.",
    outcomes: ["Organise tasks and calendars", "Write professional messages", "Handle information carefully"],
    modules: [
      { id: "va-1", title: "Remote work foundations", lessons: [{ id: "va-1-1", title: "Communication and task planning", objective: "Clarify requests, deadlines and priorities.", resourceUrl: "https://support.google.com/a/users/" }], tasks: [{ id: "va-t1", title: "Build a weekly task plan", brief: "Create a realistic schedule with priorities and deadlines." }] },
      { id: "va-2", title: "Documents and spreadsheets", lessons: [{ id: "va-2-1", title: "Organising digital information", objective: "Create clear documents and simple tracking sheets.", resourceUrl: "https://support.google.com/docs/" }], tasks: [{ id: "va-t2", title: "Create a simple tracker", brief: "Build a task tracker with owner, due date and status." }] },
      { id: "va-3", title: "Professional handoff", lessons: [{ id: "va-3-1", title: "Updates and confidentiality", objective: "Send concise progress updates and protect client information.", resourceUrl: "https://support.google.com/a/users/" }], tasks: [{ id: "va-t3", title: "Write a project update", brief: "Summarise completed work, blockers and next steps without sharing private data." }] }
    ]
  },
  {
    id: "web-development",
    title: "Website Development",
    category: "Technology",
    level: "beginner",
    duration: "4–6 weeks",
    device: "Computer recommended",
    summary: "Understand HTML, CSS and JavaScript by building a small responsive page.",
    outcomes: ["Structure a page with HTML", "Style a responsive layout", "Add simple interactions"],
    modules: [
      { id: "wd-1", title: "HTML foundations", lessons: [{ id: "wd-1-1", title: "Page structure and semantic HTML", objective: "Build a page with meaningful headings, links and sections.", resourceUrl: "https://developer.mozilla.org/en-US/docs/Learn_web_development" }], tasks: [{ id: "wd-t1", title: "Build a profile page", brief: "Create a simple page with an introduction, skills and contact link." }] },
      { id: "wd-2", title: "CSS and responsive design", lessons: [{ id: "wd-2-1", title: "Layout and mobile-first CSS", objective: "Make a page readable on narrow and wide screens.", resourceUrl: "https://developer.mozilla.org/en-US/docs/Learn_web_development" }], tasks: [{ id: "wd-t2", title: "Make the page responsive", brief: "Test your page at phone and desktop widths." }] },
      { id: "wd-3", title: "JavaScript basics", lessons: [{ id: "wd-3-1", title: "Events and simple interactions", objective: "Add one useful interaction with JavaScript.", resourceUrl: "https://developer.mozilla.org/en-US/docs/Learn_web_development" }], tasks: [{ id: "wd-t3", title: "Publish a small project", brief: "Share a working demo and explain what it does." }] }
    ]
  }
]);