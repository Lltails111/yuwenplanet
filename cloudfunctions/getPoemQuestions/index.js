const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { grade, count = 3 } = event
  
  if (!grade) {
    return { code: 400, message: '缺少年级参数' }
  }
  
  try {
    const targetGrade = parseInt(grade)
    
    // 获取题目，按难度排序，随机抽取
    const result = await db.collection('poem_questions')
      .aggregate()
      .match({
        grade: targetGrade
      })
      .sample({ size: count })
      .end()
    
    if (result.list.length === 0) {
      return {
        code: 200,
        data: [],
        message: '暂无题目'
      }
    }
    
    // 处理题目，返回前端需要的格式
    const questions = result.list.map(q => {
      // 解析诗句行，识别填空位置
      const parsedLines = q.poemLines.map(line => {
        const segments = []
        const blankPattern = /_{2,}/g  // 匹配连续下划线
        let lastIndex = 0
        let match
        
        while ((match = blankPattern.exec(line)) !== null) {
          // 填空前的文字
          if (match.index > lastIndex) {
            segments.push({
              type: 'text',
              content: line.substring(lastIndex, match.index)
            })
          }
          
          // 填空区域
          segments.push({
            type: 'blank',
            length: match[0].length,
            answer: '',  // 答案不返回给前端
            userAnswer: '',
            index: segments.length
          })
          
          lastIndex = match.index + match[0].length
        }
        
        // 填空后的文字
        if (lastIndex < line.length) {
          segments.push({
            type: 'text',
            content: line.substring(lastIndex)
          })
        }
        
        return { segments, originalLine: line }
      })
      
      // 返回题目（不包含答案）
      return {
        _id: q._id,
        poemTitle: q.poemTitle,
        author: q.author,
        dynasty: q.dynasty,
        poemLines: parsedLines,
        fullContent: q.fullContent,
        explain: q.explain,
        imageUrl: q.imageUrl || '',
        answers: q.answers  // 答案仍不返回，但前端需要知道答案数量
      }
    })
    
    // 移除 answers 字段
    const safeQuestions = questions.map(q => {
      const { answers, ...rest } = q
      return rest
    })
    
    return {
      code: 200,
      data: safeQuestions
    }
  } catch (err) {
    console.error('getPoemQuestions error:', err)
    return {
      code: 500,
      message: '获取题目失败',
      error: err.message
    }
  }
}