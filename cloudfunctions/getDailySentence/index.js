const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { grade = 1 } = event
  
  try {
    const today = new Date()
    const year = today.getFullYear()
    const month = (today.getMonth() + 1).toString().padStart(2, '0')
    const day = today.getDate().toString().padStart(2, '0')
    const todayStr = `${year}-${month}-${day}`
    
    // 从 sentences 集合获取今日推荐
    const result = await db.collection('sentences')
      .where({
        publishDate: todayStr,
        grade: parseInt(grade)
      })
      .get()
    
    if (result.data.length > 0) {
      return {
        code: 200,
        data: result.data[0]
      }
    }
    
    // 如果没有今日推荐，返回默认数据
    const defaultSentences = {
      1: {
        category: '识字',
        content: '弯弯的月儿小小的船，小小的船儿两头尖。',
        grade: 1
      },
      2: {
        category: '写景',
        content: '秋天的枫叶像一团团燃烧的火焰，又像一只只火红的蝴蝶在空中翩翩起舞。',
        grade: 2
      },
      3: {
        category: '哲理',
        content: '少年易老学难成，一寸光阴不可轻。',
        grade: 3
      }
    }
    
    return {
      code: 200,
      data: defaultSentences[grade] || defaultSentences[1]
    }
    
  } catch (err) {
    console.error('getDailySentence error:', err)
    return {
      code: 500,
      message: '获取每日好句失败'
    }
  }
}