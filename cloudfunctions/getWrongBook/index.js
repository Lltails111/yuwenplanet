// cloudfunctions/getWrongBook/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { questionType, page = 1, pageSize = 100 } = event
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  
  try {
    // 构建查询条件
    let query = db.collection('wrong_books').where({
      _openid: openid
    })
    
    if (questionType) {
      query = query.where({ questionType })
    }
    
    const skip = (page - 1) * pageSize
    const result = await query
      .orderBy('lastWrongTime', 'desc')
      .skip(skip)
      .limit(pageSize)
      .get()
    
    // 获取各类型数量
    const charCount = await db.collection('wrong_books').where({
      _openid: openid,
      questionType: 'char'
    }).count()
    
    const pinyinCount = await db.collection('wrong_books').where({
      _openid: openid,
      questionType: 'pinyin'
    }).count()
    
    const poemCount = await db.collection('wrong_books').where({
      _openid: openid,
      questionType: 'poem'
    }).count()
    
    return {
      code: 200,
      data: {
        list: result.data,
        charCount: charCount.total,
        pinyinCount: pinyinCount.total,
        poemCount: poemCount.total,
        total: result.data.length,
        page,
        pageSize
      }
    }
  } catch (err) {
    console.error('getWrongBook error:', err)
    return {
      code: 500,
      message: '获取错题本失败',
      error: err.message
    }
  }
}