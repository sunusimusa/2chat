// Category-based, bilingual next-action guidance for a goal.
// This is practical starter guidance, not generated personalized coaching.
const GUIDES = {
  learn_skill: {
    ha: ["Zaɓi takamaiman skill ɗaya da za ka koya.", "Nemo darasi na beginner daga tushe mai kyau.", "Yi practice na minti 20–30 a yau.", "Rubuta abin da ka koya kuma ka ƙara milestone na gaba."],
    en: ["Choose one specific skill to focus on.", "Find a beginner lesson from a reliable source.", "Practice for 20–30 minutes today.", "Record what you learned and add your next milestone."]
  },
  grow_business: {
    ha: ["Rubuta abin da kake sayarwa da wanda zai saya.", "Yi magana da mutane 3 masu yiwuwa su zama customers.", "Zaɓi hanya ɗaya ta tallata kayanka.", "Gwada tallan, sannan ka rubuta sakamakon."],
    en: ["Write down what you sell and who needs it.", "Talk to 3 potential customers.", "Choose one channel to promote your offer.", "Test the promotion and record the result."]
  },
  learn_english: {
    ha: ["Zaɓi kalmomin Turanci 5 da za ka koya yau.", "Saurari gajeren audio ko video na beginner.", "Yi magana da waɗannan kalmomin cikin jimloli.", "Maimaita su gobe kafin ka ƙara sababbi."],
    en: ["Choose 5 English words to learn today.", "Listen to a short beginner audio or video.", "Use the words in your own sentences aloud.", "Review them tomorrow before adding new words."]
  },
  become_creator: {
    ha: ["Zaɓi topic ɗaya da kake son ƙirƙirar content a kai.", "Rubuta idea guda ɗaya mai amfani ga audience.", "Ƙirƙiri gajeren video ko post.", "Duba feedback sannan ka inganta na gaba."],
    en: ["Choose one topic for your content.", "Write one useful idea for your audience.", "Create a short video or post.", "Review feedback and improve the next piece."]
  },
  fitness: {
    ha: ["Zaɓi ƙaramin buri mai aminci da zai dace da kai.", "Fara da motsa jiki mai sauƙi ko tafiya.", "Ka tsara lokacin da za ka maimaita shi.", "Bibiyi yadda kake ji; kada ka tilasta wa jikinka."],
    en: ["Choose a small, safe goal that fits your ability.", "Start with gentle exercise or a walk.", "Schedule when you will repeat it.", "Track how you feel and avoid pushing through pain."]
  },
  career: {
    ha: ["Zaɓi irin aikin da kake son nema.", "Duba skills da ake buƙata a job ɗin.", "Gyara CV ɗinka domin wannan aikin.", "Nemi aiki ɗaya ko ka yi practice na interview."],
    en: ["Choose the type of role you want.", "Review the skills required for that role.", "Tailor your CV to the role.", "Apply to one opening or practice an interview."]
  },
  personal_growth: {
    ha: ["Zaɓi halayya ɗaya da kake son ingantawa.", "Sanya ƙaramin mataki da za ka iya yi kullum.", "Ka rubuta lokacin da zai fi sauƙi ka yi shi.", "Duba ci gabanka bayan kwana bakwai."],
    en: ["Choose one habit you want to improve.", "Set a small action you can repeat daily.", "Pick a time when it is easiest to do it.", "Review your progress after seven days."]
  },
  other: {
    ha: ["Bayyana burinka a cikin jumla ɗaya.", "Raba shi zuwa matakai 2–5 masu yiwuwa.", "Zaɓi mataki mafi sauƙi da za ka fara yau.", "Duba sakamakon, sannan ka tsara mataki na gaba."],
    en: ["Describe your goal in one clear sentence.", "Break it into 2–5 achievable steps.", "Choose the easiest action to start today.", "Review the result and plan your next step."]
  }
};
function getGoalActionGuide(category, language) {
  const guide = GUIDES[category] || GUIDES.other;
  return { language: language === "ha" ? "ha" : "en", actions: [...(language === "ha" ? guide.ha : guide.en)] };
}
module.exports = { getGoalActionGuide };
