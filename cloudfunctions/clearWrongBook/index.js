// cloudfunctions/clearWrongBook/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { questionType } = event
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  
  try {
    let query = db.collection('wrong_books').where({
      _openid: openid
    })
    
    if (questionType) {
      query = query.where({ questionType })
    }
    
    const wrongList = await query.get()
    
    // 批量删除
    const deletePromises = wrongList.data.map(item => 
      db.collection('wrong_books').doc(item._id).remove()
    )
    await Promise.all(deletePromises)
    
    return { code: 200, message: '清空成功' }
  } catch (err) {
    console.error('clearWrongBook error:', err)
    return { code: 500, message: '清空失败' }
  }
}