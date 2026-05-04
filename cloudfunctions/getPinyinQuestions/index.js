// cloudfunctions/getPinyinQuestions/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { grade, count = 10 } = event
  
  if (!grade) {
    return { code: 400, message: '缺少年级参数' }
  }
  
  try {
    const targetGrade = parseInt(grade)
    
    const result = await db.collection('pinyin_questions')
      .aggregate()
      .match({ grade: targetGrade })
      .sample({ size: count })
      .end()
    
    if (result.list.length === 0) {
      return {
        code: 200,
        data: getLocalQuestions(targetGrade, count),
        message: '使用本地数据'
      }
    }
    
    return {
      code: 200,
      data: result.list
    }
  } catch (err) {
    console.error('getPinyinQuestions error:', err)
    return {
      code: 200,
      data: getLocalQuestions(parseInt(grade), count),
      message: '使用本地数据'
    }
  }
}

function getLocalQuestions(grade, count) {
  const localData = [
    {
      grade: 1,
      word: '一行白鹭',
      highlight: '行',
      options: ['yī háng bái lù', 'yī xíng bái lù', 'yì háng bái lù', 'yì xíng bái lù'],
      correctIndex: 0,
      correctPinyin: 'yī háng bái lù',
      explain: '“行”在这里指排列成行，读háng，不读xíng。'
    },
    {
      grade: 1,
      word: '音乐',
      highlight: '乐',
      options: ['yīn yuè', 'yīn lè', 'yīn yào', 'yīn luò'],
      correctIndex: 1,
      correctPinyin: 'yīn lè',
      explain: '“乐”在“音乐”中读lè，在“快乐”中也读lè。'
    }
  ]
  
  const result = []
  for (let i = 0; i < count; i++) {
    result.push({
      ...localData[i % localData.length],
      _id: `local_${grade}_${i}`
    })
  }
  return result
}