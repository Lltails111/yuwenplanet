// cloudfunctions/getCharQuestions/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { grade, count = 10 } = event
  
  if (!grade) {
    return { code: 400, message: '缺少年级参数' }
  }
  
  try {
    const targetGrade = parseInt(grade)
    
    const result = await db.collection('similar_char_questions')
      .aggregate()
      .match({ grade: targetGrade })
      .sample({ size: count })
      .end()
    
    if (result.list.length === 0) {
      // 返回本地备用数据
      return {
        code: 200,
        data: getLocalQuestions(targetGrade, count),
        message: '使用本地数据'
      }
    }
    
    // 处理题目数据
    const questions = result.list.map(q => {
      // 如果有 characters 字段，直接使用；否则从 leftChar/rightChar 构建
      let characters = q.characters
      if (!characters && q.leftChar && q.rightChar) {
        characters = [
          { char: q.leftChar, correctWord: q.correctWord || (q.leftWords ? q.leftWords[0] : `${q.leftChar}字`) },
          { char: q.rightChar, correctWord: q.correctWord2 || (q.rightWords ? q.rightWords[0] : `${q.rightChar}字`) }
        ]
      }
      
      // 生成 allBlocks
      let allBlocks = q.allBlocks
      if (!allBlocks && characters) {
        allBlocks = []
        characters.forEach(c => {
          const word = c.correctWord
          const chars = word.split('')
          chars.forEach(char => {
            allBlocks.push({ char: char, origin: c.char })
          })
        })
      }
      
      return {
        _id: q._id,
        grade: q.grade,
        characters: characters,
        allBlocks: allBlocks,
        explain: q.explain || `区分${characters.map(c => c.char).join('、')}`,
        difficulty: q.difficulty || 1
      }
    })
    
    return {
      code: 200,
      data: questions
    }
  } catch (err) {
    console.error('getCharQuestions error:', err)
    return {
      code: 200,
      data: getLocalQuestions(parseInt(grade), count),
      message: '使用本地数据'
    }
  }
}

// 本地备用数据
function getLocalQuestions(grade, count) {
  const localQuestions = [
    {
      _id: 'local_1',
      grade: 1,
      characters: [
        { char: "拔", correctWord: "拔河" },
        { char: "拨", correctWord: "拨动" }
      ],
      allBlocks: [
        { char: "拔", origin: "拔" }, { char: "河", origin: "拔" },
        { char: "拨", origin: "拨" }, { char: "动", origin: "拨" },
      ],
      explain: "拔：拉出来；拨：用手推动"
    },
    {
      _id: 'local_2',
      grade: 1,
      characters: [
        { char: "已", correctWord: "已经" },
        { char: "己", correctWord: "自己" }
      ],
      allBlocks: [
        { char: "已", origin: "已" }, { char: "经", origin: "已" },
        { char: "自", origin: "己" }, { char: "己", origin: "己" }
      ],
      explain: "已：已经；己：自己"
    },
    {
      _id: 'local_3',
      grade: 2,
      characters: [
        { char: "辨", correctWord: "分辨" },
        { char: "辩", correctWord: "辩论" },
        { char: "瓣", correctWord: "花瓣" }
      ],
      allBlocks: [
        { char: "辨", origin: "辨" }, { char: "分", origin: "辨" },
        { char: "辩", origin: "辩" }, { char: "论", origin: "辩" },
        { char: "瓣", origin: "瓣" }, { char: "花", origin: "瓣" }
      ],
      explain: "辨：分辨；辩：辩论；瓣：花瓣"
    },
    {
      _id: 'local_4',
      grade: 2,
      characters: [
        { char: "燥", correctWord: "干燥" },
        { char: "躁", correctWord: "急躁" }
      ],
      allBlocks: [
        { char: "燥", origin: "燥" }, { char: "干", origin: "燥" },
        { char: "躁", origin: "躁" }, { char: "急", origin: "躁" }
      ],
      explain: "燥：干燥（火字旁）；躁：急躁（足字旁）"
    },
    {
      _id: 'local_5',
      grade: 3,
      characters: [
        { char: "慕", correctWord: "羡慕" },
        { char: "幕", correctWord: "屏幕" }
      ],
      allBlocks: [
        { char: "慕", origin: "慕" }, { char: "羡", origin: "慕" },
        { char: "幕", origin: "幕" }, { char: "屏", origin: "幕" }
      ],
      explain: "慕：羡慕（心字底）；幕：屏幕（巾字底）"
    }
  ]
  
  // 根据年级筛选
  const filtered = localQuestions.filter(q => q.grade === grade || q.grade <= grade)
  
  // 扩充到指定数量
  const result = []
  for (let i = 0; i < count; i++) {
    result.push({
      ...filtered[i % filtered.length],
      _id: `local_${grade}_${i}`
    })
  }
  
  return result
}