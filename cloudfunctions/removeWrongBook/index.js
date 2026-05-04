// cloudfunctions/removeWrongBook/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { wrongId } = event
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  
  try {
    const result = await db.collection('wrong_books').doc(wrongId).get()
    
    if (result.data._openid !== openid) {
      return { code: 403, message: '无权操作' }
    }
    
    await db.collection('wrong_books').doc(wrongId).remove()
    
    return { code: 200, message: '移除成功' }
  } catch (err) {
    console.error('removeWrongBook error:', err)
    return { code: 500, message: '移除失败' }
  }
}