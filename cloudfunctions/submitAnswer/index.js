// cloudfunctions/submitAnswer/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  
  // ==================== 1. 任务完成记录 ====================
  const { taskType, completed, date, correctCount, totalCount, wrongCount, grade } = event
  
  if (taskType && completed) {
    try {
      // 1.1 记录任务完成（无论是否首次，都记录完成历史）
      await db.collection('task_records').add({
        data: {
          _openid: openid,
          taskType: taskType,
          completed: true,
          date: date || new Date().toISOString().split('T')[0],
          correctCount: correctCount || 0,
          totalCount: totalCount || 0,
          wrongCount: wrongCount || 0,
          grade: grade || 1,
          createdAt: db.serverDate()
        }
      })
      
      // 1.2 检查是否已领取奖励
      const rewardCheck = await db.collection('task_rewards').where({
        _openid: openid,
        taskType: taskType,
        date: date || new Date().toISOString().split('T')[0]
      }).get()
      
      let rewardEarned = false
      
      // 1.3 如果是首次完成，发放奖励
      if (rewardCheck.data.length === 0) {
        // 记录奖励已领取
        await db.collection('task_rewards').add({
          data: {
            _openid: openid,
            taskType: taskType,
            date: date || new Date().toISOString().split('T')[0],
            rewarded: true,
            rewardTime: db.serverDate()
          }
        })
        
        // 发放积分奖励（每个任务10积分）
        await db.collection('users').where({
          _openid: openid
        }).update({
          data: {
            points: _.inc(10),
            [`${taskType}Rewards`]: _.inc(1),
            totalRewards: _.inc(1)
          }
        })
        
        rewardEarned = true
      }
      
      return {
        code: 200,
        data: {
          rewardEarned: rewardEarned,
          message: rewardEarned ? '任务完成，获得10积分奖励！' : '任务完成（今日已领取过奖励）'
        }
      }
    } catch (err) {
      console.error('记录任务完成失败', err)
      return { code: 500, message: '记录失败' }
    }
  }
  
  // ==================== 2. 普通答题记录 ====================
  const { questionType, questionId, userAnswer, isCorrect, timeSpent } = event
  
  if (questionType && questionId) {
    try {
      // 记录答题历史
      await db.collection('answer_records').add({
        data: {
          _openid: openid,
          questionType,
          questionId,
          userAnswer,
          isCorrect,
          timeSpent: timeSpent || 0,
          grade: grade || 1,
          answerDate: db.serverDate()
        }
      })
      
      // 处理错题本
      if (!isCorrect) {
        const wrongRes = await db.collection('wrong_books').where({
          _openid: openid,
          questionType,
          questionId
        }).get()
        
        if (wrongRes.data.length > 0) {
          await db.collection('wrong_books').doc(wrongRes.data[0]._id).update({
            data: {
              wrongCount: _.inc(1),
              lastWrongTime: db.serverDate()
            }
          })
        } else {
          let questionContent = ''
          if (questionType === 'pinyin') {
            const poemRes = await db.collection('pinyin_questions').doc(questionId).get()
            questionContent = poemRes.data.word
          } else if (questionType === 'char') {
            const charRes = await db.collection('similar_char_questions').doc(questionId).get()
            questionContent = `${charRes.data.leftChar} vs ${charRes.data.rightChar}`
          } else if (questionType === 'poem') {
            const poemRes = await db.collection('poem_questions').doc(questionId).get()
            questionContent = poemRes.data.poemTitle
          }
          
          await db.collection('wrong_books').add({
            data: {
              _openid: openid,
              questionType,
              questionId,
              questionContent,
              correctAnswer: isCorrect ? '' : (await this.getCorrectAnswer(questionType, questionId)),
              userAnswer,
              wrongCount: 1,
              grade: grade || 1,
              lastWrongTime: db.serverDate(),
              createdAt: db.serverDate()
            }
          })
        }
      }
      
      return { code: 200, data: { isCorrect } }
    } catch (err) {
      console.error('记录答题失败', err)
      return { code: 500, message: '记录失败' }
    }
  }
  
  return { code: 400, message: '缺少必要参数' }
}

// 辅助函数：获取正确答案
async function getCorrectAnswer(questionType, questionId) {
  const db = cloud.database()
  if (questionType === 'pinyin') {
    const res = await db.collection('pinyin_questions').doc(questionId).get()
    return res.data.correctPinyin
  } else if (questionType === 'char') {
    const res = await db.collection('similar_char_questions').doc(questionId).get()
    return `${res.data.leftWords.join('、')} / ${res.data.rightWords.join('、')}`
  } else if (questionType === 'poem') {
    const res = await db.collection('poem_questions').doc(questionId).get()
    return res.data.answer
  }
  return ''
}