import type { BibleSection, BookMeta, CanonMode, TrilingualText } from './types.js';

export interface CanonicalBookDescriptor {
  canonId: string;
  order: number;
  section: BibleSection;
  chapters: number;
  titles: TrilingualText;
  canons: CanonMode[];
  aliases: string[];
}

export const BIBLE_SECTION_LABELS: Record<BibleSection, TrilingualText> = {
  pentateuch: { en: 'Torah / Pentateuch', am: 'ኦሪት (ሕግ)', gez: 'ኦሪት' },
  historical: { en: 'Historical Books', am: 'ታሪክ', gez: 'መጻሕፍተ ታሪክ' },
  wisdom: { en: 'Wisdom & Psalms', am: 'መዝሙርና ጥበብ', gez: 'መጻሕፍተ ጥበብ' },
  major_prophets: { en: 'Major Prophets', am: 'ዐበይት ነቢያት', gez: 'ዐበይት ነቢያት' },
  minor_prophets: { en: 'Minor Prophets', am: 'ደቂቀ ነቢያት', gez: 'ደቂቀ ነቢያት' },
  deuterocanon_ot: { en: 'Deuterocanonical & Ethiopic OT', am: 'ቀኖናውያን (ዲዩትሮካኖኒካል)', gez: 'መጻሕፍተ ብሉይ ተዋሕዶ' },
  gospels: { en: 'Four Gospels', am: 'ወንጌላት', gez: 'ወንጌላት' },
  acts: { en: 'Acts of the Apostles', am: 'የሐዋርያት ሥራ', gez: 'ግብረ ሐዋርያት' },
  pauline: { en: 'Pauline Epistles', am: 'የጳውሎስ መልእክታት', gez: 'መልእክታተ ጳውሎስ' },
  general_epistles: { en: 'Catholic Epistles', am: 'አጠቃላይ መልእክታት', gez: 'መልእክታት' },
  revelation: { en: 'Revelation', am: 'የዮሐንስ ራእይ', gez: 'ራእየ ዮሐንስ' },
  deuterocanon_nt: { en: 'EOTC Broader NT / Church Order', am: 'ሥርዓተ ቤተ ክርስቲያን (ሐዲስ ኪዳን)', gez: 'መጻሕፍተ ሥርዓት' }
};

const ALL_CANONS: CanonMode[] = ['narrow-81', 'broad-81', 'protestant-66'];
const EOTC_CANONS: CanonMode[] = ['narrow-81', 'broad-81'];
const BROAD_ONLY: CanonMode[] = ['broad-81'];

/**
 * Authoritative EOTC 81+ book registry with English, Amharic, Ge'ez titles and jump aliases.
 * Note: Uses USFM `EZK` for Ezekiel, `1ES` for Ezra Kale (1 Esdras), and `2ES` for Ezra Sutuel (2 Esdras).
 */
export const EOTC_CANON_REGISTRY: readonly CanonicalBookDescriptor[] = [
  // Pentateuch (5)
  { canonId: 'GEN', order: 1, section: 'pentateuch', chapters: 50, titles: { en: 'Genesis', am: 'ኦሪት ዘፍጥረት', gez: 'ኦሪት ዘፍጥረት' }, canons: ALL_CANONS, aliases: ['gen', 'genesis', 'ዘፍ', 'ዘፍጥረት'] },
  { canonId: 'EXO', order: 2, section: 'pentateuch', chapters: 40, titles: { en: 'Exodus', am: 'ኦሪት ዘጸአት', gez: 'ኦሪት ዘፀአት' }, canons: ALL_CANONS, aliases: ['exo', 'exod', 'exodus', 'ዘጸ', 'ዘጸአት', 'ዘፀአት'] },
  { canonId: 'LEV', order: 3, section: 'pentateuch', chapters: 27, titles: { en: 'Leviticus', am: 'ኦሪት ዘሌዋውያን', gez: 'ኦሪት ዘሌዋውያን' }, canons: ALL_CANONS, aliases: ['lev', 'leviticus', 'ዘሌ', 'ዘሌዋውያን'] },
  { canonId: 'NUM', order: 4, section: 'pentateuch', chapters: 36, titles: { en: 'Numbers', am: 'ኦሪት ዘኍልቍ', gez: 'ኦሪት ዘኍልቍ' }, canons: ALL_CANONS, aliases: ['num', 'numbers', 'ዘኍ', 'ዘኍልቍ', 'ዘኁልቁ'] },
  { canonId: 'DEU', order: 5, section: 'pentateuch', chapters: 34, titles: { en: 'Deuteronomy', am: 'ኦሪት ዘዳግም', gez: 'ኦሪት ዘዳግም' }, canons: ALL_CANONS, aliases: ['deu', 'deut', 'deuteronomy', 'ዘዳ', 'ዘዳግም'] },

  // Historical (12)
  { canonId: 'JOS', order: 6, section: 'historical', chapters: 24, titles: { en: 'Joshua', am: 'መጽሐፈ ኢያሱ', gez: 'መጽሐፈ ኢያሱ' }, canons: ALL_CANONS, aliases: ['jos', 'josh', 'joshua', 'ኢያ', 'ኢያሱ'] },
  { canonId: 'JDG', order: 7, section: 'historical', chapters: 21, titles: { en: 'Judges', am: 'መጽሐፈ መሣፍንት', gez: 'መጽሐፈ መሣፍንት' }, canons: ALL_CANONS, aliases: ['jdg', 'judg', 'judges', 'መሣ', 'መሣፍንት', 'መሳፍንት'] },
  { canonId: 'RUT', order: 8, section: 'historical', chapters: 4, titles: { en: 'Ruth', am: 'መጽሐፈ ሩት', gez: 'መጽሐፈ ሩት' }, canons: ALL_CANONS, aliases: ['rut', 'ruth', 'ሩት'] },
  { canonId: '1SA', order: 9, section: 'historical', chapters: 31, titles: { en: '1 Samuel', am: '1ኛ ሳሙኤል', gez: 'ቀዳማዊ ሳሙኤል' }, canons: ALL_CANONS, aliases: ['1sa', '1sam', '1 samuel', '1ሳሙ', '1 ሳሙኤል', '፩ ሳሙኤል'] },
  { canonId: '2SA', order: 10, section: 'historical', chapters: 24, titles: { en: '2 Samuel', am: '2ኛ ሳሙኤል', gez: 'ካልእ ሳሙኤል' }, canons: ALL_CANONS, aliases: ['2sa', '2sam', '2 samuel', '2ሳሙ', '2 ሳሙኤል', '፪ ሳሙኤል'] },
  { canonId: '1KI', order: 11, section: 'historical', chapters: 22, titles: { en: '1 Kings', am: '1ኛ ነገሥት', gez: 'ቀዳማዊ ነገሥት' }, canons: ALL_CANONS, aliases: ['1ki', '1kgs', '1 kings', '1ነገ', '1 ነገሥት', '፩ ነገሥት'] },
  { canonId: '2KI', order: 12, section: 'historical', chapters: 25, titles: { en: '2 Kings', am: '2ኛ ነገሥት', gez: 'ካልእ ነገሥት' }, canons: ALL_CANONS, aliases: ['2ki', '2kgs', '2 kings', '2ነገ', '2 ነገሥት', '፪ ነገሥት'] },
  { canonId: '1CH', order: 13, section: 'historical', chapters: 29, titles: { en: '1 Chronicles', am: '1ኛ ዜና መዋዕል', gez: 'ቀዳማዊ ዜና መዋዕል' }, canons: ALL_CANONS, aliases: ['1ch', '1chr', '1 chronicles', '1ዜና', '1 ዜና', '፩ ዜና'] },
  { canonId: '2CH', order: 14, section: 'historical', chapters: 36, titles: { en: '2 Chronicles', am: '2ኛ ዜና መዋዕል', gez: 'ካልእ ዜና መዋዕል' }, canons: ALL_CANONS, aliases: ['2ch', '2chr', '2 chronicles', '2ዜና', '2 ዜና', '፪ ዜና'] },
  { canonId: 'EZR', order: 15, section: 'historical', chapters: 10, titles: { en: 'Ezra', am: 'መጽሐፈ ዕዝራ', gez: 'መጽሐፈ ዕዝራ' }, canons: ALL_CANONS, aliases: ['ezr', 'ezra', 'ዕዝ', 'ዕዝራ'] },
  { canonId: 'NEH', order: 16, section: 'historical', chapters: 13, titles: { en: 'Nehemiah', am: 'መጽሐፈ ነህምያ', gez: 'መጽሐፈ ነህምያ' }, canons: ALL_CANONS, aliases: ['neh', 'nehemiah', 'ነህ', 'ነህምያ'] },
  { canonId: 'EST', order: 17, section: 'historical', chapters: 10, titles: { en: 'Esther', am: 'መጽሐፈ አስቴር', gez: 'መጽሐፈ አስቴር' }, canons: ALL_CANONS, aliases: ['est', 'esther', 'አስ', 'አስቴር'] },

  // Ethiopic & LXX OT Deuterocanon (placed alongside OT canon)
  { canonId: 'JUB', order: 18, section: 'deuterocanon_ot', chapters: 50, titles: { en: 'Jubilees (Kufale)', am: 'መጽሐፈ ኩፋሌ', gez: 'መጽሐፈ ኩፋሌ' }, canons: EOTC_CANONS, aliases: ['jub', 'jubilees', 'kufale', 'ኩፋሌ', 'መጽሐፈ ኩፋሌ'] },
  { canonId: '1EN', order: 19, section: 'deuterocanon_ot', chapters: 108, titles: { en: '1 Enoch (Henok)', am: 'መጽሐፈ ሄኖክ', gez: 'መጽሐፈ ሄኖክ' }, canons: EOTC_CANONS, aliases: ['1en', 'en', 'enoch', '1 enoch', 'henok', 'ሄኖክ', 'መጽሐፈ ሄኖክ'] },
  { canonId: 'TOB', order: 20, section: 'deuterocanon_ot', chapters: 14, titles: { en: 'Tobit', am: 'መጽሐፈ ጦቢት', gez: 'መጽሐፈ ጦቢት' }, canons: EOTC_CANONS, aliases: ['tob', 'tobit', 'ጦቢት', 'መጽሐፈ ጦቢት'] },
  { canonId: 'JDT', order: 21, section: 'deuterocanon_ot', chapters: 16, titles: { en: 'Judith', am: 'መጽሐፈ ዮዲት', gez: 'መጽሐፈ ዮዲት' }, canons: EOTC_CANONS, aliases: ['jdt', 'judith', 'ዮዲት', 'መጽሐፈ ዮዲት'] },
  { canonId: 'ESG', order: 22, section: 'deuterocanon_ot', chapters: 16, titles: { en: 'Greek Esther (Additions)', am: 'ተረፈ አስቴር', gez: 'ተረፈ አስቴር' }, canons: EOTC_CANONS, aliases: ['esg', 'add esther', 'greek esther', 'ተረፈ አስቴር'] },
  { canonId: '1ES', order: 23, section: 'deuterocanon_ot', chapters: 9, titles: { en: 'Ezra Kale (1 Esdras)', am: 'ዕዝራ ካልእ', gez: 'ዕዝራ ካልእ' }, canons: EOTC_CANONS, aliases: ['1es', 'ezra kale', 'ezkale', '1 esdras', 'ዕዝራ ካልእ'] },
  { canonId: '2ES', order: 24, section: 'deuterocanon_ot', chapters: 16, titles: { en: 'Ezra Sutuel (2 Esdras)', am: 'ዕዝራ ሱቱኤል', gez: 'ዕዝራ ሱቱኤል' }, canons: EOTC_CANONS, aliases: ['2es', 'ezs', 'ezra sutuel', 'sutuel', '2 esdras', 'ዕዝራ ሱቱኤል', 'ሱቱኤል'] },
  { canonId: '1MEQ', order: 25, section: 'deuterocanon_ot', chapters: 36, titles: { en: '1 Meqabyan', am: '1ኛ መቃብያን', gez: 'ቀዳማዊ መቃብያን' }, canons: EOTC_CANONS, aliases: ['1meq', 'meq1', '1 meqabyan', 'meqabyan 1', '1መቃ', '1 መቃብያን', '፩ መቃብያን', 'መቃብያን ፩'] },
  { canonId: '2MEQ', order: 26, section: 'deuterocanon_ot', chapters: 21, titles: { en: '2 Meqabyan', am: '2ኛ መቃብያን', gez: 'ካልእ መቃብያን' }, canons: EOTC_CANONS, aliases: ['2meq', 'meq2', '2 meqabyan', '2መቃ', '2 መቃብያን', '፪ መቃብያን'] },
  { canonId: '3MEQ', order: 27, section: 'deuterocanon_ot', chapters: 10, titles: { en: '3 Meqabyan', am: '3ኛ መቃብያን', gez: 'ሣልሳዊ መቃብያን' }, canons: EOTC_CANONS, aliases: ['3meq', 'meq3', '3 meqabyan', '3መቃ', '3 መቃብያን', '፫ መቃብያን'] },

  // Wisdom & Psalms (5 + 5 EOTC)
  { canonId: 'JOB', order: 28, section: 'wisdom', chapters: 42, titles: { en: 'Job', am: 'መጽሐፈ ኢዮብ', gez: 'መጽሐፈ ኢዮብ' }, canons: ALL_CANONS, aliases: ['job', 'ኢዮ', 'ኢዮብ'] },
  { canonId: 'PSA', order: 29, section: 'wisdom', chapters: 150, titles: { en: 'Psalms (Mezmure Dawit)', am: 'መዝሙረ ዳዊት', gez: 'መዝሙረ ዳዊት' }, canons: ALL_CANONS, aliases: ['ps', 'psa', 'psalm', 'psalms', 'dawit', 'mezmur', 'mezmure dawit', 'መዝ', 'ዳዊት', 'መዝሙር', 'መዝሙረ ዳዊት'] },
  { canonId: 'PS2', order: 30, section: 'deuterocanon_ot', chapters: 1, titles: { en: 'Psalm 151', am: 'መዝሙር ፻፶፩', gez: 'መዝሙር ፻፶፩' }, canons: EOTC_CANONS, aliases: ['ps2', 'ps151', 'psalm 151', 'መዝ 151', 'መዝሙር 151', '፻፶፩'] },
  { canonId: 'PRO', order: 31, section: 'wisdom', chapters: 31, titles: { en: 'Proverbs (Messale)', am: 'መጽሐፈ ምሳሌ', gez: 'መጽሐፈ ምሳሌ' }, canons: ALL_CANONS, aliases: ['pro', 'prov', 'proverbs', 'messale', 'ምሳ', 'ምሳሌ'] },
  { canonId: 'TEG', order: 32, section: 'deuterocanon_ot', chapters: 6, titles: { en: 'Admonition (Tegsas)', am: 'መጽሐፈ ተግሣጽ', gez: 'መጽሐፈ ተግሣጽ' }, canons: EOTC_CANONS, aliases: ['teg', 'tegsas', 'admonition', 'ተግሣጽ', 'መጽሐፈ ተግሣጽ'] },
  { canonId: 'ECC', order: 33, section: 'wisdom', chapters: 12, titles: { en: 'Ecclesiastes', am: 'መጽሐፈ መክብብ', gez: 'መጽሐፈ መክብብ' }, canons: ALL_CANONS, aliases: ['ecc', 'eccl', 'ecclesiastes', 'መክ', 'መክብብ'] },
  { canonId: 'SNG', order: 34, section: 'wisdom', chapters: 8, titles: { en: 'Song of Songs', am: 'መኃልየ መኃልይ', gez: 'መኃልየ መኃልይ' }, canons: ALL_CANONS, aliases: ['sng', 'song', 'sos', 'song of solomon', 'song of songs', 'መኃ', 'መኃልየ', 'ማኅልይ'] },
  { canonId: 'WIS', order: 35, section: 'deuterocanon_ot', chapters: 19, titles: { en: 'Wisdom of Solomon', am: 'መጽሐፈ ጥበብ', gez: 'መጽሐፈ ጥበብ' }, canons: EOTC_CANONS, aliases: ['wis', 'wisdom', 'ጥበብ', 'መጽሐፈ ጥበብ'] },
  { canonId: 'SIR', order: 36, section: 'deuterocanon_ot', chapters: 51, titles: { en: 'Sirach (Ecclesiasticus)', am: 'መጽሐፈ ሲራክ', gez: 'መጽሐፈ ሲራክ' }, canons: EOTC_CANONS, aliases: ['sir', 'sirach', 'ecclesiasticus', 'ሲራክ', 'መጽሐፈ ሲራክ'] },

  // Major Prophets + Baruch/Daniel additions
  { canonId: 'ISA', order: 37, section: 'major_prophets', chapters: 66, titles: { en: 'Isaiah', am: 'ትንቢተ ኢሳይያስ', gez: 'ትንቢተ ኢሳይያስ' }, canons: ALL_CANONS, aliases: ['isa', 'isaiah', 'ኢሳ', 'ኢሳይያስ'] },
  { canonId: 'JER', order: 38, section: 'major_prophets', chapters: 52, titles: { en: 'Jeremiah', am: 'ትንቢተ ኤርምያስ', gez: 'ትንቢተ ኤርምያስ' }, canons: ALL_CANONS, aliases: ['jer', 'jeremiah', 'ኤር', 'ኤርምያስ'] },
  { canonId: 'LAM', order: 39, section: 'major_prophets', chapters: 5, titles: { en: 'Lamentations', am: 'ሰቆቃወ ኤርምያስ', gez: 'ሰቆቃወ ኤርምያስ' }, canons: ALL_CANONS, aliases: ['lam', 'lamentations', 'ሰቆ', 'ሰቆቃው', 'ሰቆቃወ ኤርምያስ'] },
  { canonId: 'BAR', order: 40, section: 'deuterocanon_ot', chapters: 5, titles: { en: 'Baruch', am: 'መጽሐፈ ባሮክ', gez: 'መጽሐፈ ባሮክ' }, canons: EOTC_CANONS, aliases: ['bar', 'baruch', 'ባሮክ', 'መጽሐፈ ባሮክ'] },
  { canonId: 'LJE', order: 41, section: 'deuterocanon_ot', chapters: 1, titles: { en: 'Letter of Jeremiah', am: 'ተረፈ ኤርምያስ', gez: 'ተረፈ ኤርምያስ' }, canons: EOTC_CANONS, aliases: ['lje', 'letter of jeremiah', 'ተረፈ ኤርምያስ'] },
  { canonId: '4BAR', order: 42, section: 'deuterocanon_ot', chapters: 9, titles: { en: '4 Baruch (Terefe Baruch)', am: 'ተረፈ ባሮክ', gez: 'ተረፈ ባሮክ' }, canons: EOTC_CANONS, aliases: ['4bar', '4 baruch', 'terefe baruch', 'ተረፈ ባሮክ'] },
  { canonId: 'EZK', order: 43, section: 'major_prophets', chapters: 48, titles: { en: 'Ezekiel', am: 'ትንቢተ ሕዝቅኤል', gez: 'ትንቢተ ሕዝቅኤል' }, canons: ALL_CANONS, aliases: ['ezk', 'eze', 'ezek', 'ezekiel', 'ሕዝ', 'ሕዝቅኤል', 'ህዝቅኤል'] },
  { canonId: 'DAN', order: 44, section: 'major_prophets', chapters: 12, titles: { en: 'Daniel', am: 'ትንቢተ ዳንኤል', gez: 'ትንቢተ ዳንኤል' }, canons: ALL_CANONS, aliases: ['dan', 'daniel', 'ዳን', 'ዳንኤል'] },
  { canonId: 'DAG', order: 45, section: 'deuterocanon_ot', chapters: 14, titles: { en: 'Greek Daniel (Susanna & Bel)', am: 'ተረፈ ዳንኤል (ሶስና)', gez: 'ዳንኤል ዘግሪክ' }, canons: EOTC_CANONS, aliases: ['dag', 'susanna', 'bel', 'greek daniel', 'ሶስና', 'ተረፈ ዳንኤል'] },
  { canonId: 'MAN', order: 46, section: 'deuterocanon_ot', chapters: 1, titles: { en: 'Prayer of Manasseh', am: 'ጸሎተ ምናሴ', gez: 'ጸሎተ ምናሴ' }, canons: EOTC_CANONS, aliases: ['man', 'manasseh', 'prayer of manasseh', 'ምናሴ', 'ጸሎተ ምናሴ'] },

  // Minor Prophets (12)
  { canonId: 'HOS', order: 47, section: 'minor_prophets', chapters: 14, titles: { en: 'Hosea', am: 'ትንቢተ ሆሴዕ', gez: 'ትንቢተ ሆሴዕ' }, canons: ALL_CANONS, aliases: ['hos', 'hosea', 'ሆሴ', 'ሆሴዕ'] },
  { canonId: 'JOL', order: 48, section: 'minor_prophets', chapters: 3, titles: { en: 'Joel', am: 'ትንቢተ ኢዮኤል', gez: 'ትንቢተ ኢዮኤል' }, canons: ALL_CANONS, aliases: ['jol', 'joel', 'ኢዮኤል'] },
  { canonId: 'AMO', order: 49, section: 'minor_prophets', chapters: 9, titles: { en: 'Amos', am: 'ትንቢተ አሞጽ', gez: 'ትንቢተ አሞጽ' }, canons: ALL_CANONS, aliases: ['amo', 'amos', 'አሞ', 'አሞጽ'] },
  { canonId: 'OBA', order: 50, section: 'minor_prophets', chapters: 1, titles: { en: 'Obadiah', am: 'ትንቢተ አብድዩ', gez: 'ትንቢተ አብድዩ' }, canons: ALL_CANONS, aliases: ['oba', 'obad', 'obadiah', 'አብድ', 'አብድዩ'] },
  { canonId: 'JON', order: 51, section: 'minor_prophets', chapters: 4, titles: { en: 'Jonah', am: 'ትንቢተ ዮናስ', gez: 'ትንቢተ ዮናስ' }, canons: ALL_CANONS, aliases: ['jon', 'jonah', 'ዮና', 'ዮናስ'] },
  { canonId: 'MIC', order: 52, section: 'minor_prophets', chapters: 7, titles: { en: 'Micah', am: 'ትንቢተ ሚክያስ', gez: 'ትንቢተ ሚክያስ' }, canons: ALL_CANONS, aliases: ['mic', 'micah', 'ሚክ', 'ሚክያስ'] },
  { canonId: 'NAM', order: 53, section: 'minor_prophets', chapters: 3, titles: { en: 'Nahum', am: 'ትንቢተ ናሆም', gez: 'ትንቢተ ናሆም' }, canons: ALL_CANONS, aliases: ['nam', 'nahum', 'ናሆ', 'ናሆም'] },
  { canonId: 'HAB', order: 54, section: 'minor_prophets', chapters: 3, titles: { en: 'Habakkuk', am: 'ትንቢተ ዕንባቆም', gez: 'ትንቢተ ዕንባቆም' }, canons: ALL_CANONS, aliases: ['hab', 'habakkuk', 'ዕንባ', 'ዕንባቆም'] },
  { canonId: 'ZEP', order: 55, section: 'minor_prophets', chapters: 3, titles: { en: 'Zephaniah', am: 'ትንቢተ ሶፎንያስ', gez: 'ትንቢተ ሶፎንያስ' }, canons: ALL_CANONS, aliases: ['zep', 'zeph', 'zephaniah', 'ሶፎ', 'ሶፎንያስ'] },
  { canonId: 'HAG', order: 56, section: 'minor_prophets', chapters: 2, titles: { en: 'Haggai', am: 'ትንቢተ ሐጌ', gez: 'ትንቢተ ሐጌ' }, canons: ALL_CANONS, aliases: ['hag', 'haggai', 'ሐጌ', 'ሀጌ'] },
  { canonId: 'ZEC', order: 57, section: 'minor_prophets', chapters: 14, titles: { en: 'Zechariah', am: 'ትንቢተ ዘካርያስ', gez: 'ትንቢተ ዘካርያስ' }, canons: ALL_CANONS, aliases: ['zec', 'zech', 'zechariah', 'ዘካ', 'ዘካርያስ'] },
  { canonId: 'MAL', order: 58, section: 'minor_prophets', chapters: 4, titles: { en: 'Malachi', am: 'ትንቢተ ሚልክያስ', gez: 'ትንቢተ ሚልክያስ' }, canons: ALL_CANONS, aliases: ['mal', 'malachi', 'ሚል', 'ሚልክያስ'] },

  // New Testament (27)
  { canonId: 'MAT', order: 59, section: 'gospels', chapters: 28, titles: { en: 'Matthew', am: 'የማቴዎስ ወንጌል', gez: 'ወንጌለ ማቴዎስ' }, canons: ALL_CANONS, aliases: ['mat', 'matt', 'matthew', 'mt', 'ማቴ', 'ማቴዎስ'] },
  { canonId: 'MRK', order: 60, section: 'gospels', chapters: 16, titles: { en: 'Mark', am: 'የማርቆስ ወንጌል', gez: 'ወንጌለ ማርቆስ' }, canons: ALL_CANONS, aliases: ['mrk', 'mark', 'mk', 'ማር', 'ማርቆስ'] },
  { canonId: 'LUK', order: 61, section: 'gospels', chapters: 24, titles: { en: 'Luke', am: 'የሉቃስ ወንጌል', gez: 'ወንጌለ ሉቃስ' }, canons: ALL_CANONS, aliases: ['luk', 'luke', 'lk', 'ሉቃ', 'ሉቃስ'] },
  { canonId: 'JHN', order: 62, section: 'gospels', chapters: 21, titles: { en: 'John', am: 'የዮሐንስ ወንጌል', gez: 'ወንጌለ ዮሐንስ' }, canons: ALL_CANONS, aliases: ['jhn', 'jn', 'john', 'ዮሐ', 'ዮሐንስ'] },
  { canonId: 'ACT', order: 63, section: 'acts', chapters: 28, titles: { en: 'Acts', am: 'የሐዋርያት ሥራ', gez: 'ግብረ ሐዋርያት' }, canons: ALL_CANONS, aliases: ['act', 'acts', 'የሐዋ', 'ሐዋርያት', 'ግብረ ሐዋርያት'] },
  { canonId: 'ROM', order: 64, section: 'pauline', chapters: 16, titles: { en: 'Romans', am: 'ወደ ሮሜ ሰዎች', gez: 'መልእክተ ሮሜ' }, canons: ALL_CANONS, aliases: ['rom', 'romans', 'ሮሜ'] },
  { canonId: '1CO', order: 65, section: 'pauline', chapters: 16, titles: { en: '1 Corinthians', am: '1ኛ ቆሮንቶስ', gez: 'ቀዳማዊ ቆሮንቶስ' }, canons: ALL_CANONS, aliases: ['1co', '1cor', '1 corinthians', '1ቆሮ', '1 ቆሮንቶስ', '፩ ቆሮንቶስ'] },
  { canonId: '2CO', order: 66, section: 'pauline', chapters: 13, titles: { en: '2 Corinthians', am: '2ኛ ቆሮንቶስ', gez: 'ካልእ ቆሮንቶስ' }, canons: ALL_CANONS, aliases: ['2co', '2cor', '2 corinthians', '2ቆሮ', '2 ቆሮንቶስ', '፪ ቆሮንቶስ'] },
  { canonId: 'GAL', order: 67, section: 'pauline', chapters: 6, titles: { en: 'Galatians', am: 'ወደ ገላትያ ሰዎች', gez: 'መልእክተ ገላትያ' }, canons: ALL_CANONS, aliases: ['gal', 'galatians', 'ገላ', 'ገላትያ'] },
  { canonId: 'EPH', order: 68, section: 'pauline', chapters: 6, titles: { en: 'Ephesians', am: 'ወደ ኤፌሶን ሰዎች', gez: 'መልእክተ ኤፌሶን' }, canons: ALL_CANONS, aliases: ['eph', 'ephesians', 'ኤፌ', 'ኤፌሶን'] },
  { canonId: 'PHP', order: 69, section: 'pauline', chapters: 4, titles: { en: 'Philippians', am: 'ወደ ፊልጵስዩስ ሰዎች', gez: 'መልእክተ ፊልጵስዩስ' }, canons: ALL_CANONS, aliases: ['php', 'phil', 'philippians', 'ፊል', 'ፊልጵስዩስ'] },
  { canonId: 'COL', order: 70, section: 'pauline', chapters: 4, titles: { en: 'Colossians', am: 'ወደ ቆላስይስ ሰዎች', gez: 'መልእክተ ቆላስይስ' }, canons: ALL_CANONS, aliases: ['col', 'colossians', 'ቆላ', 'ቆላስይስ'] },
  { canonId: '1TH', order: 71, section: 'pauline', chapters: 5, titles: { en: '1 Thessalonians', am: '1ኛ ተሰሎንቄ', gez: 'ቀዳማዊ ተሰሎንቄ' }, canons: ALL_CANONS, aliases: ['1th', '1thess', '1 thessalonians', '1ተሰ', '1 ተሰሎንቄ', '፩ ተሰሎንቄ'] },
  { canonId: '2TH', order: 72, section: 'pauline', chapters: 3, titles: { en: '2 Thessalonians', am: '2ኛ ተሰሎንቄ', gez: 'ካልእ ተሰሎንቄ' }, canons: ALL_CANONS, aliases: ['2th', '2thess', '2 thessalonians', '2ተሰ', '2 ተሰሎንቄ', '፪ ተሰሎንቄ'] },
  { canonId: '1TI', order: 73, section: 'pauline', chapters: 6, titles: { en: '1 Timothy', am: '1ኛ ጢሞቴዎስ', gez: 'ቀዳማዊ ጢሞቴዎስ' }, canons: ALL_CANONS, aliases: ['1ti', '1tim', '1 timothy', '1ጢሞ', '1 ጢሞቴዎስ', '፩ ጢሞቴዎስ'] },
  { canonId: '2TI', order: 74, section: 'pauline', chapters: 4, titles: { en: '2 Timothy', am: '2ኛ ጢሞቴዎስ', gez: 'ካልእ ጢሞቴዎስ' }, canons: ALL_CANONS, aliases: ['2ti', '2tim', '2 timothy', '2ጢሞ', '2 ጢሞቴዎስ', '፪ ጢሞቴዎስ'] },
  { canonId: 'TIT', order: 75, section: 'pauline', chapters: 3, titles: { en: 'Titus', am: 'ወደ ቲቶ', gez: 'መልእክተ ቲቶ' }, canons: ALL_CANONS, aliases: ['tit', 'titus', 'ቲቶ'] },
  { canonId: 'PHM', order: 76, section: 'pauline', chapters: 1, titles: { en: 'Philemon', am: 'ወደ ፊልሞና', gez: 'መልእክተ ፊልሞና' }, canons: ALL_CANONS, aliases: ['phm', 'philemon', 'ፊልሞ', 'ፊልሞና'] },
  { canonId: 'HEB', order: 77, section: 'pauline', chapters: 13, titles: { en: 'Hebrews', am: 'ወደ ዕብራውያን', gez: 'መልእክተ ዕብራውያን' }, canons: ALL_CANONS, aliases: ['heb', 'hebrews', 'ዕብ', 'ዕብራውያን'] },
  { canonId: 'JAS', order: 78, section: 'general_epistles', chapters: 5, titles: { en: 'James', am: 'የያዕቆብ መልእክት', gez: 'መልእክተ ያዕቆብ' }, canons: ALL_CANONS, aliases: ['jas', 'james', 'ያዕ', 'ያዕቆብ'] },
  { canonId: '1PE', order: 79, section: 'general_epistles', chapters: 5, titles: { en: '1 Peter', am: '1ኛ ጴጥሮስ', gez: 'ቀዳማዊ ጴጥሮስ' }, canons: ALL_CANONS, aliases: ['1pe', '1pet', '1 peter', '1ጴጥ', '1 ጴጥሮስ', '፩ ጴጥሮስ'] },
  { canonId: '2PE', order: 80, section: 'general_epistles', chapters: 3, titles: { en: '2 Peter', am: '2ኛ ጴጥሮስ', gez: 'ካልእ ጴጥሮስ' }, canons: ALL_CANONS, aliases: ['2pe', '2pet', '2 peter', '2ጴጥ', '2 ጴጥሮስ', '፪ ጴጥሮስ'] },
  { canonId: '1JN', order: 81, section: 'general_epistles', chapters: 5, titles: { en: '1 John', am: '1ኛ ዮሐንስ', gez: 'ቀዳማዊ ዮሐንስ' }, canons: ALL_CANONS, aliases: ['1jn', '1john', '1 john', '1ዮሐ', '1 ዮሐንስ', '፩ ዮሐንስ'] },
  { canonId: '2JN', order: 82, section: 'general_epistles', chapters: 1, titles: { en: '2 John', am: '2ኛ ዮሐንስ', gez: 'ካልእ ዮሐንስ' }, canons: ALL_CANONS, aliases: ['2jn', '2john', '2 john', '2ዮሐ', '2 ዮሐንስ', '፪ ዮሐንስ'] },
  { canonId: '3JN', order: 83, section: 'general_epistles', chapters: 1, titles: { en: '3 John', am: '3ኛ ዮሐንስ', gez: 'ሣልሳዊ ዮሐንስ' }, canons: ALL_CANONS, aliases: ['3jn', '3john', '3 john', '3ዮሐ', '3 ዮሐንስ', '፫ ዮሐንስ'] },
  { canonId: 'JUD', order: 84, section: 'general_epistles', chapters: 1, titles: { en: 'Jude', am: 'የይሁዳ መልእክት', gez: 'መልእክተ ይሁዳ' }, canons: ALL_CANONS, aliases: ['jud', 'jude', 'ይሁ', 'ይሁዳ'] },
  { canonId: 'REV', order: 85, section: 'revelation', chapters: 22, titles: { en: 'Revelation', am: 'የዮሐንስ ራእይ', gez: 'ራእየ ዮሐንስ' }, canons: ALL_CANONS, aliases: ['rev', 'revelation', 'ራእ', 'ራእይ'] },

  // EOTC Broader NT / Church Order (8 books)
  { canonId: 'SIN', order: 86, section: 'deuterocanon_nt', chapters: 36, titles: { en: 'Sinodos (Church Canons)', am: 'መጽሐፈ ሲኖዶስ', gez: 'ሲኖዶስ' }, canons: BROAD_ONLY, aliases: ['sin', 'sinodos', 'ሲኖዶስ'] },
  { canonId: 'KID1', order: 87, section: 'deuterocanon_nt', chapters: 1, titles: { en: 'Book of the Covenant I', am: 'መጽሐፈ ኪዳን ቀዳማዊ', gez: 'መጽሐፈ ኪዳን ቀዳማዊ' }, canons: BROAD_ONLY, aliases: ['kid1', 'covenant 1', 'metsihafe kidan 1', 'ኪዳን 1'] },
  { canonId: 'KID2', order: 88, section: 'deuterocanon_nt', chapters: 1, titles: { en: 'Book of the Covenant II', am: 'መጽሐፈ ኪዳን ካልእ', gez: 'መጽሐፈ ኪዳን ካልእ' }, canons: BROAD_ONLY, aliases: ['kid2', 'covenant 2', 'metsihafe kidan 2', 'ኪዳን 2'] },
  { canonId: 'TESTLD', order: 89, section: 'deuterocanon_nt', chapters: 60, titles: { en: 'Testament of Our Lord', am: 'ኪዳነ እግዚእነ', gez: 'ኪዳን ዘእግዚእነ' }, canons: BROAD_ONLY, aliases: ['testld', 'testament of our lord', 'ኪዳነ እግዚእነ'] },
  { canonId: '1CLM', order: 90, section: 'deuterocanon_nt', chapters: 67, titles: { en: '1 Clement (Qalementos)', am: 'መጽሐፈ ቀሌምንጦስ', gez: 'ቀሌምንጦስ' }, canons: BROAD_ONLY, aliases: ['1clm', 'clem', '1 clement', 'clement', 'qalementos', 'ቀሌምንጦስ'] },
  { canonId: 'DID', order: 91, section: 'deuterocanon_nt', chapters: 43, titles: { en: 'Didascalia', am: 'መጽሐፈ ዲድስቅልያ', gez: 'ዲድስቅልያ' }, canons: BROAD_ONLY, aliases: ['did', 'didascalia', 'ዲድስቅልያ'] },
  { canonId: 'MYSHE', order: 92, section: 'deuterocanon_nt', chapters: 7, titles: { en: 'Mysteries of Heaven & Earth', am: 'ምሥጢረ ሰማይ ወምድር (ዘቀሌምንጦስ)', gez: 'ምሥጢረ ሰማይ ወምድር' }, canons: BROAD_ONLY, aliases: ['myshe', 'mysteries of heaven', 'mysteries of heaven and earth', 'ምሥጢረ ሰማይ', 'ምሥጢረ ሰማይ ወምድር'] },
  { canonId: 'TEACH', order: 93, section: 'deuterocanon_nt', chapters: 5, titles: { en: 'Book of Mysteries (Tehmherte Hebuat)', am: 'ትምህርተ ኅቡዓት', gez: 'ትምህርተ ኅቡዓት' }, canons: BROAD_ONLY, aliases: ['teach', 'tehmherte hebuat', 'book of mysteries', 'ትምህርተ ኅቡዓት', 'ትምህርተ ህቡአት'] }
];

export function filterBooksByCanon(
  books: readonly BookMeta[],
  mode: CanonMode,
  canonLists?: Partial<Record<CanonMode, string[]>>
): BookMeta[] {
  const allowSet = canonLists?.[mode] ? new Set(canonLists[mode]) : null;
  return books.filter((book) => {
    if (allowSet) return allowSet.has(book.canonId);
    if (book.canons && book.canons.length > 0) return book.canons.includes(mode);
    const registryEntry = EOTC_CANON_REGISTRY.find((r) => r.canonId === book.canonId);
    return registryEntry ? registryEntry.canons.includes(mode) : mode !== 'protestant-66';
  });
}

export function groupBooksBySection(
  books: readonly BookMeta[],
  mode: CanonMode,
  canonLists?: Partial<Record<CanonMode, string[]>>
): Array<{ section: BibleSection; labels: TrilingualText; books: BookMeta[] }> {
  const filtered = filterBooksByCanon(books, mode, canonLists);
  const buckets = new Map<BibleSection, BookMeta[]>();

  for (const book of filtered) {
    const arr = buckets.get(book.section);
    if (arr) arr.push(book);
    else buckets.set(book.section, [book]);
  }

  const orderedSections = Object.keys(BIBLE_SECTION_LABELS) as BibleSection[];
  return orderedSections
    .filter((section) => buckets.has(section))
    .map((section) => ({
      section,
      labels: BIBLE_SECTION_LABELS[section],
      books: buckets.get(section)!
    }));
}

export function findBookDescriptor(canonId: string): CanonicalBookDescriptor | undefined {
  const upper = canonId.trim().toUpperCase();
  return EOTC_CANON_REGISTRY.find((b) => b.canonId === upper);
}
