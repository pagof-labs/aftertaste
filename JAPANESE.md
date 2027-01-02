# Playing in Japanese

The commands understood by every story with `locale: japanese`. A story can add its own words to these.

## Game commands

| Command | Japanese |
| --- | --- |
| Inventory | 持ち物, もちもの, 所持品 |
| Look around | 見回す, 見回して, 見まわす, 見まわして, みまわす, みまわして, 周りを見る, 周りを見て, まわりを見る, まわりを見て |
| Memories | 記憶, きおく, 思い出, おもいで, 思い出す, 思い出して, おもいだす, おもいだして |
| Score | スコア, 得点, 点数 |
| Statistics | 統計, とうけい |
| Help | ヘルプ, へるぷ, 使い方, つかいかた, 遊び方, あそびかた |
| Save | セーブ, セーブする, セーブして, 保存, 保存する, 保存して |
| Load | ロード, ロードする, ロードして |
| Restart | 最初から, さいしょから, やり直す, やり直して, やりなおす, やりなおして |
| Quit | 終了, 終了する, やめる, やめて |

Add a number to read one memory: `記憶 1`.

## Directions

| Direction | Japanese |
| --- | --- |
| North | 北, きた |
| Northeast | 北東, ほくとう, 東北 |
| East | 東, ひがし |
| Southeast | 南東, なんとう, 東南 |
| South | 南, みなみ |
| Southwest | 南西, なんせい, 西南 |
| West | 西, にし |
| Northwest | 北西, ほくせい, 西北 |
| Up | 上, うえ |
| Down | 下, した |

A direction works alone (`北`) or with a verb of movement (`北へ行く`, `北に進む`).

## Verbs

| Action | Japanese | Example |
| --- | --- | --- |
| Go | 行く, 行って, いく, いって | 北へ行く |
| | 進む, 進んで, すすむ, すすんで | 東に進む |
| | 歩く, 歩いて, あるく, あるいて | 南へ歩く |
| | 走る, 走って, はしる, はしって | 西へ走る |
| Fly | 飛ぶ, 飛んで, とぶ, とんで | 上へ飛ぶ |
| Wait | 待つ, 待って, まつ, まって | 待つ |
| Examine | 調べる, 調べて, しらべる, しらべて | 花を調べる |
| | 見る, 見て, みる, みて | 花を見る |
| Open | 開ける, 開けて, あける, あけて | 扉を開ける |
| | 開く, 開いて, ひらく, ひらいて | 扉を開く |
| Close | 閉める, 閉めて, しめる, しめて | 扉を閉める |
| | 閉じる, 閉じて, とじる, とじて | 扉を閉じる |
| Take | 取る, 取って, とる, とって | 鍵を取る |
| | 拾う, 拾って, ひろう, ひろって | 鍵を拾う |
| Drop | 捨てる, 捨てて, すてる, すてて | 鍵を捨てる |
| | 落とす, 落として, おとす, おとして | 鍵を落とす |
| Put | 入れる, 入れて, いれる, いれて | 鍵を箱に入れる |
| | 置く, 置いて, おく, おいて | 鍵を机に置く |

## Rules

- **Word order:** the verb comes last: `鍵を取る`.
- **Particles are required:** `鍵を取る` works, `鍵取る` does not. The known particles are を, に, へ, で, と, から and が. に and へ are interchangeable.
- **Two objects:** some verbs added by a story need two objects. Mark the one acted upon with を; the order is free. `扉を鍵で解錠する` and `鍵で扉を解錠する` both mean "unlock the door with the key".
- **From a container:** `箱から鍵を取る` and `鍵を箱から取る` take the key only from the box. `箱から取る` asks 何を？.
- **More things:** と or 、 joins the names before を: `鍵とランプを取る`, `鍵とランプを箱に入れる`.
- **More commands:** 。 separates them: `鍵を取る。北へ行く`. If one fails, the next ones are ignored.
- **Everything:** 全部, ぜんぶ, すべて or 全て, only to take, drop or put: `全部を取る`. Here the particle can be omitted: `全部取る`. Also with a container: `箱から全部取る`, `箱に全部入れる`.
- **What is already known can be omitted:** after `鍵を調べる`, `取る` alone takes the key, and so does `それを取る`. If nothing has been named yet, the game asks 何を？, and `鍵` is enough as an answer. This is only for the verbs with one object.
- **Again:** もう一度 or もういちど repeats the last command.
- **Transcript:** トランスクリプト saves in a text file all that was typed and printed.
- **Yourself:** 自分, 私 or わたし is the character that you play: `自分を調べる`.
- **Which one:** if a name can mean more than one thing, the game asks which one. Answer with its name: `赤い花`. Two things with the same name are called with the place they come from: `庭の花`.
- **Spaces are optional:** `鍵を取る` and `鍵 を 取る` are the same. Full-width letters, digits and spaces are accepted too, and the punctuation 、！？ is ignored.
- **Verb forms:** only the forms listed above are accepted: the dictionary form and the て form, in kanji or kana. Others, such as 取ります or 取った, are not understood.
- **Politeness:** ください and 下さい can follow a command, and change nothing: `鍵を取ってください`.
- **見る needs an object:** `花を見る` examines the flower. To look around, use 見回す or 周りを見る.
- **English commands** also work: `inventory`, `north`, `save`. In a sentence, keep the Japanese order and particles: `鍵を take`.

## For story authors

See "Japanese stories" in the [README](README.md#japanese-stories) for how to write a Japanese story and add verbs. The built-in words are defined in [reserved.json](resources/brew/reserved.json): when you change them, update this page too.
