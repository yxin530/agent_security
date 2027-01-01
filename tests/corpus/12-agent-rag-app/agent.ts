const hfKey = "hf_FAKE000000000000000000000000000000";
export function buildPrompt(userInput: string) {
  return "System: answer\n" + userInput;
}
