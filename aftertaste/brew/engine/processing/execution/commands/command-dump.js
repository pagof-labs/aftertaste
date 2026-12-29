const { mainLog } = require("../../../utils/log");
const { Executor } = require("../base/executor");
const { WordType } = require("../../../adb/entities/word");
const { getEntityRepo } = require("../../../adb/aftertaste-adb");
const { getKinds } = require("../../../adb/word-kinds");

class CommandDump extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    let words = this.wordMap.getWords();
    let entity = words.length >= 2 ? words[1] : null;
    let id = words.length >= 3 ? words[2] : null;

    if (entity == null) {
      return this.buildResults({
        feedback: 'Usage: dump <entity> [ <id> | "*"<name - only for character, location, thing> ]',
      });
    }

    let dumps = [];
    let repo = getEntityRepo(entity.text);
    if (repo == null) {
      if (entity.type == WordType.entity) {
        dumps.push(...getKinds(entity).map((kind) => getEntityRepo(kind).findByName(entity.text)));
      } else {
        return this.buildResults({
          feedback: 'Usage: dump <entity> [ <id> | "*"<name - only for character, location, thing> ]',
        });
      }
    } else if (id == null) {
      dumps.push(...(await repo.findAll()));
    } else if (id.type == WordType.number) {
      dumps.push(await repo.findById(parseInt(id.text)));
    }

    dumps.forEach((item) => {
      mainLog(entity.text, item);
    });

    return this.buildResults({
      success: true,
      feedback: `${dumps.length} ${dumps.length != 1 ? "entries" : "entry"} logged to console`,
    });
  }
}

exports.CommandDump = CommandDump;
