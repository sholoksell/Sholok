/** "clear this chat", "chat clear koro", "নতুন করে শুরু করো": a command for the chat itself, never a product. */
const CLEAR_CHAT = [
  /^(?:please |pls )?(?:clear|reset|delete|erase|remove)(?: (?:this|the|all|my|entire|whole))*(?: (?:chat|chats|conversation|history|messages?))+(?: please| pls)?$/,
  /^(?:please )?(?:clear|reset)(?: all)?$/,
  /^(?:(?:ei|sob|shob|puro|amar) )*(?:chat|message|messages|msg|history|conversation)(?: (?:gula|gulo|ta|history))? (?:clear|delete|reset|remove|muche|mucho|muchhe)(?: (?:koro|kor|korun|koren|kore|dao|daw|den|din|felo|felun))*$/,
  /^(?:notun|natun|notone) (?:kore|vabe|bhabe) (?:shuru|suru) (?:koro|kori|korun|korbo|korte chai)$/,
  /^(?:start over|new chat|start a new chat|restart chat)$/,
  /^(?:(?:এই|সব|পুরো|আমার) )*(?:চ্যাট|মেসেজ|বার্তা|কথোপকথন|হিস্ট্রি)(?:টা|টি|গুলো|গুলা)? (?:পরিষ্কার|ক্লি.{1,2}ার|ডিলিট|রিসেট|মুছে)(?: (?:করো|করুন|কর|করে|দাও|দিন|ফেলো|ফেলুন))*$/,
  /^(?:(?:সব|পুরো) )?(?:চ্যাট|মেসেজ|বার্তা)(?:গুলো)? (?:মুছো|মুছুন)$/,
  /^নতুন (?:করে|ভাবে) শুরু (?:করো|করুন|করি|করতে চাই)$/,
];

export const isClearCommand = (text: string) => { const s = text.normalize("NFC").toLowerCase().replace(/[।.!?,]+/g, ' ').replace(/\s+/g, ' ').trim(); return CLEAR_CHAT.some(re => re.test(s)); };
