const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { poetName } = event
  
  console.log('getPoetInfo 收到请求:', poetName)
  
  if (!poetName) {
    return { code: 400, message: '缺少诗人名称参数' }
  }
  
  try {
    // 从诗人库查询
    const result = await db.collection('poets')
      .where({
        name: poetName
      })
      .get()
    
    if (result.data.length > 0) {
      // 只返回简介和生平，不返回作品列表和图片
      const { representativeWorks, imageUrl, ...poetInfo } = result.data[0]
      return {
        code: 200,
        data: poetInfo
      }
    }
    
    // 如果没有找到，返回默认信息
    return {
      code: 200,
      data: {
        name: poetName,
        dynasty: '唐代',
        intro: `${poetName}是唐代著名诗人，留下了许多脍炙人口的诗篇。`,
        lifeStory: [
          { year: '生卒年不详', desc: `${poetName}是唐代诗人，诗风清新自然。` }
        ]
      }
    }
  } catch (err) {
    console.error('getPoetInfo error:', err)
    return {
      code: 500,
      message: '获取诗人信息失败',
      error: err.message
    }
  }
}