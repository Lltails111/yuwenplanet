const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  
  console.log('登录请求，openid:', openid)
  
  try {
    // 查询用户是否存在
    const userRes = await db.collection('users').where({
      _openid: openid
    }).get()
    
    let isNewUser = false
    if (userRes.data.length === 0) {
      // 创建新用户
      await db.collection('users').add({
        data: {
          _openid: openid,
          nickName: '',
          avatarUrl: '',
          grade: 0,
          points: 0,
          wrongCount: 0,
          favoriteCount: 0,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate()
        }
      })
      isNewUser = true
      console.log('创建新用户成功')
    } else {
      console.log('用户已存在')
    }
    
    return {
      code: 200,
      openid: openid,
      isNewUser: isNewUser
    }
  } catch (err) {
    console.error('登录失败:', err)
    return {
      code: 500,
      message: err.message,
      openid: openid
    }
  }
}