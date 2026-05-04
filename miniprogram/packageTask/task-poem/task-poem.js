// pages/task-poem/task-poem.js
const app = getApp()

Page({
  data: {
    grade: 1,
    loading: true,
    questions: [],
    currentIndex: 0,
    currentQuestion: null,
    totalCount: 0,
    
    // 选题相关
    showQuestionList: false,
    questionList: [],
    
    // 诗词相关
    poemLines: [],
    userAnswers: [],
    showAnswer: false,
    showCorrectAnswers: false,
    isFavorite: false,
    focusBlankIndex: -1,
    
    // 作者介绍
    poetInfo: null,
    currentTab: 'intro',
    
    // 答题状态
    canSubmit: false,
    wrongQuestions: [],
    correctAnswers: [],
    allQuestionsAnswered: false,
    
    // 计时
    startTime: 0,
    
    // 滚动相关
    scrollTop: 0,
    scrollViewHeight: 0,
    
    // 键盘相关
    keyboardHeight: 0
  },

  onLoad(options) {
    const grade = parseInt(options.grade) || 1
    this.setData({ grade, startTime: Date.now() })
    this.loadQuestions()
    
    // 监听键盘高度变化
    wx.onKeyboardHeightChange(res => {
      this.setData({ keyboardHeight: res.height })
    })
  },

  onReady() {
    this.getScrollViewHeight()
  },

  onUnload() {
    // 移除键盘监听
    wx.offKeyboardHeightChange()
  },

  getScrollViewHeight() {
    const query = wx.createSelectorQuery()
    query.select('.scroll-area').boundingClientRect()
    query.exec(res => {
      if (res[0]) {
        this.setData({ scrollViewHeight: res[0].height })
      }
    })
  },

  loadQuestions() {
    this.setData({ loading: true })
    
    wx.cloud.callFunction({
      name: 'getPoemQuestions',
      data: {
        grade: this.data.grade,
        count: 5
      },
      success: res => {
        if (res.result && res.result.code === 200 && res.result.data && res.result.data.length > 0) {
          const questions = res.result.data
          const validQuestions = questions.filter(q => {
            return q.poemLines && Array.isArray(q.poemLines) && q.poemLines.length > 0
          })
          
          if (validQuestions.length === 0) {
            this.loadLocalQuestions()
            return
          }
          
          const enhancedQuestions = validQuestions.map(q => ({
            ...q,
            userAnswers: [],
            isAnswered: false,
            isCorrect: false,
            answerTime: null,
            isFavorite: false
          }))
          
          const questionList = enhancedQuestions.map((q, idx) => ({
            index: idx,
            title: q.poemTitle,
            author: q.author,
            isAnswered: q.isAnswered,
            isCorrect: q.isCorrect
          }))
          
          this.setData({
            questions: enhancedQuestions,
            totalCount: enhancedQuestions.length,
            currentQuestion: enhancedQuestions[0],
            questionList: questionList,
            loading: false
          })
          
          this.initUserAnswers(enhancedQuestions[0])
          
          if (enhancedQuestions[0] && enhancedQuestions[0].author) {
            this.loadPoetInfo(enhancedQuestions[0].author)
          }
        } else {
          this.loadLocalQuestions()
        }
      },
      fail: err => {
        console.error('加载诗词失败', err)
        this.loadLocalQuestions()
      }
    })
  },

  initUserAnswers(question) {
    if (!question) {
      this.setDefaultPoemLines()
      return
    }
    
    let poemLines = []
    
    if (question.poemLines && Array.isArray(question.poemLines)) {
      poemLines = question.poemLines
    } else if (question.fullContent) {
      const lines = question.fullContent.split(/[，。？\n]/).filter(l => l.trim())
      poemLines = lines
    } else {
      this.setDefaultPoemLines()
      return
    }
    
    if (poemLines.length === 0) {
      this.setDefaultPoemLines()
      return
    }
    
    const answers = question.answers || []
    const processedLines = []
    let blankCount = 0
    
    for (let i = 0; i < poemLines.length; i++) {
      const line = poemLines[i]
      if (typeof line !== 'string') continue
      
      const segments = []
      const blankPattern = /_{2,}/g
      let lastIndex = 0
      let match
      
      while ((match = blankPattern.exec(line)) !== null) {
        if (match.index > lastIndex) {
          segments.push({
            type: 'text',
            content: line.substring(lastIndex, match.index)
          })
        }
        
        const currentAnswer = (answers && answers[blankCount]) ? answers[blankCount] : ''
        const savedAnswer = question.userAnswers && question.userAnswers[blankCount] ? question.userAnswers[blankCount] : ''
        
        segments.push({
          type: 'blank',
          length: match[0].length,
          userAnswer: savedAnswer,
          answer: currentAnswer,
          blankIndex: blankCount,
          focus: false
        })
        blankCount++
        
        lastIndex = match.index + match[0].length
      }
      
      if (lastIndex < line.length) {
        segments.push({
          type: 'text',
          content: line.substring(lastIndex)
        })
      }
      
      if (segments.length === 0) {
        segments.push({
          type: 'text',
          content: line
        })
      }
      
      processedLines.push({ segments })
    }
    
    const userAnswers = question.userAnswers && question.userAnswers.length > 0 
      ? question.userAnswers 
      : new Array(blankCount).fill('')
    
    this.setData({ 
      poemLines: processedLines,
      userAnswers: userAnswers,
      correctAnswers: answers,
      showAnswer: question.isAnswered || false,
      showCorrectAnswers: question.isAnswered || false,
      isFavorite: question.isFavorite || false,
      focusBlankIndex: -1,
      scrollTop: 0
    })
    this.checkCanSubmit()
  },
  
  setDefaultPoemLines() {
    this.setData({
      poemLines: [{
        segments: [{
          type: 'text',
          content: '暂无题目数据，请检查数据库'
        }]
      }],
      userAnswers: []
    })
  },

  // 修复：支持长字段输入，不限制maxlength
  onBlankInput(e) {
    const { lineIdx, segIdx, blankIndex } = e.currentTarget.dataset
    const value = e.detail.value
    
    if (lineIdx === undefined || segIdx === undefined || blankIndex === undefined) {
      return
    }
    
    const poemLines = this.data.poemLines
    
    if (!poemLines[lineIdx] || !poemLines[lineIdx].segments[segIdx]) {
      return
    }
    
    const segment = poemLines[lineIdx].segments[segIdx]
    
    if (segment.type === 'blank') {
      segment.userAnswer = value
      
      const userAnswers = [...this.data.userAnswers]
      userAnswers[blankIndex] = value
      
      const questions = [...this.data.questions]
      const currentQ = questions[this.data.currentIndex]
      currentQ.userAnswers = [...userAnswers]
      
      this.setData({ 
        userAnswers: userAnswers,
        poemLines: poemLines,
        questions: questions
      })
      
      this.checkCanSubmit()
    }
  },
  
  onBlankFocus(e) {
    const { blankIndex, lineIdx, segIdx } = e.currentTarget.dataset
    this.setData({ focusBlankIndex: blankIndex })
    
    // 自动滚动到当前输入框位置
    setTimeout(() => {
      this.scrollToCurrentInput(lineIdx, segIdx)
    }, 100)
  },
  
  // 滚动到当前输入框
  scrollToCurrentInput(lineIdx, segIdx) {
    const query = wx.createSelectorQuery()
    query.select(`#blank-input-${lineIdx}-${segIdx}`).boundingClientRect()
    query.select('.scroll-area').boundingClientRect()
    query.exec(res => {
      if (res[0] && res[1]) {
        const inputTop = res[0].top
        const scrollTop = this.data.scrollTop
        const targetScrollTop = scrollTop + inputTop - 200
        this.setData({ scrollTop: targetScrollTop })
      }
    })
  },
  
  onBlankBlur(e) {
    const { blankIndex, lineIdx, segIdx } = e.currentTarget.dataset
    const value = e.detail.value
    
    const poemLines = this.data.poemLines
    
    if (lineIdx !== undefined && segIdx !== undefined && poemLines[lineIdx] && poemLines[lineIdx].segments[segIdx]) {
      const segment = poemLines[lineIdx].segments[segIdx]
      if (segment.type === 'blank') {
        segment.userAnswer = value
      }
    }
    
    const userAnswers = [...this.data.userAnswers]
    if (blankIndex !== undefined && userAnswers[blankIndex] !== undefined) {
      userAnswers[blankIndex] = value
    }
    
    const questions = [...this.data.questions]
    const currentQ = questions[this.data.currentIndex]
    currentQ.userAnswers = [...userAnswers]
    
    this.setData({ 
      poemLines,
      userAnswers,
      questions,
      focusBlankIndex: -1
    })
    this.checkCanSubmit()
  },

  checkCanSubmit() {
    const userAnswers = this.data.userAnswers
    const allFilled = userAnswers.length > 0 && userAnswers.every(ans => ans && ans.trim() !== '')
    this.setData({ canSubmit: allFilled })
  },

  toggleFavorite() {
    const openid = app.globalData.openid
    if (!openid) {
      wx.showModal({
        title: '提示',
        content: '请先登录后再收藏',
        confirmText: '去登录',
        success: (res) => {
          if (res.confirm) app.wxLogin()
        }
      })
      return
    }
    
    if (this.data.isFavorite) {
      this.removeFavorite()
    } else {
      this.addFavorite()
    }
  },

  addFavorite() {
    const db = wx.cloud.database()
    const currentQ = this.data.currentQuestion
    
    wx.showLoading({ title: '收藏中...' })
    
    db.collection('favorites').add({
      data: {
        questionId: currentQ._id,
        questionType: 'poem',
        poemTitle: currentQ.poemTitle,
        author: currentQ.author,
        content: currentQ.fullContent,
        explain: currentQ.explain,
        grade: currentQ.grade,
        createTime: db.serverDate(),
        source: 'poem_task'
      }
    }).then(() => {
      wx.hideLoading()
      const questions = [...this.data.questions]
      questions[this.data.currentIndex].isFavorite = true
      this.setData({ questions, isFavorite: true })
      wx.showToast({ title: '收藏成功', icon: 'success' })
    }).catch(err => {
      wx.hideLoading()
      console.error('收藏失败', err)
      wx.showToast({ title: '收藏失败', icon: 'none' })
    })
  },

  removeFavorite() {
    const db = wx.cloud.database()
    const openid = app.globalData.openid
    const currentQ = this.data.currentQuestion
    
    wx.showLoading({ title: '取消中...' })
    
    db.collection('favorites').where({
    
      questionId: currentQ._id,
      questionType: 'poem'
    }).get().then(res => {
      if (res.data.length > 0) {
        return db.collection('favorites').doc(res.data[0]._id).remove()
      }
    }).then(() => {
      wx.hideLoading()
      const questions = [...this.data.questions]
      questions[this.data.currentIndex].isFavorite = false
      this.setData({ questions, isFavorite: false })
      wx.showToast({ title: '已取消收藏', icon: 'success' })
    }).catch(err => {
      wx.hideLoading()
      console.error('取消收藏失败', err)
      wx.showToast({ title: '操作失败', icon: 'none' })
    })
  },

  // 提交答案
  submitAnswer() {
    const timeSpent = (Date.now() - this.data.startTime) / 1000
    
    const userAnswers = []
    for (let line of this.data.poemLines) {
      for (let seg of line.segments) {
        if (seg.type === 'blank') {
          userAnswers.push(seg.userAnswer || '')
        }
      }
    }
    
    const correctAnswers = this.data.correctAnswers || []
    const isCorrect = userAnswers.every((ans, idx) => ans === correctAnswers[idx])
    
    const questions = [...this.data.questions]
    const currentQ = questions[this.data.currentIndex]
    currentQ.userAnswers = [...userAnswers]
    currentQ.isAnswered = true
    currentQ.isCorrect = isCorrect
    currentQ.answerTime = Date.now()
    
    const questionList = this.data.questionList.map((q, idx) => {
      if (idx === this.data.currentIndex) {
        return { ...q, isAnswered: true, isCorrect: isCorrect }
      }
      return q
    })
    
    const allQuestionsAnswered = this.data.questions.every(q => q.isAnswered === true)
    
    this.setData({ 
      questions,
      questionList,
      showAnswer: true,
      showCorrectAnswers: true,
      isCorrect: isCorrect,
      allQuestionsAnswered
    })
    
    this.markWrongAnswers(userAnswers, correctAnswers)
    
    setTimeout(() => {
      this.setData({ scrollTop: 0 })
      setTimeout(() => {
        this.scrollToBottom()
      }, 100)
    }, 100)
    
    this.recordToDatabase(userAnswers, correctAnswers, isCorrect)
  },
  
  scrollToBottom() {
    this.setData({ scrollTop: 99999 })
    setTimeout(() => {
      this.setData({ scrollTop: 0 })
    }, 500)
  },
  
  markWrongAnswers(userAnswers, correctAnswers) {
    const poemLines = this.data.poemLines
    let answerIndex = 0
    
    for (let line of poemLines) {
      for (let seg of line.segments) {
        if (seg.type === 'blank') {
          seg.userAnswer = userAnswers[answerIndex] || ''
          seg.answer = correctAnswers[answerIndex] || ''
          answerIndex++
        }
      }
    }
    
    this.setData({ poemLines })
  },

  recordToDatabase(userAnswers, correctAnswers, isCorrect) {
    const currentQ = this.data.questions[this.data.currentIndex]
    
    wx.cloud.callFunction({
      name: 'submitAnswer',
      data: {
        questionType: 'poem',
        questionId: currentQ._id,
        userAnswer: userAnswers.join('|'),
        isCorrect: isCorrect,
        timeSpent: (Date.now() - this.data.startTime) / 1000,
        grade: this.data.grade
      },
      success: () => {
        console.log('答题记录保存成功')
      }
    })
    
    if (!isCorrect) {
      this.updateWrongBook(currentQ, userAnswers, correctAnswers)
    }
  },
  
  async updateWrongBook(question, userAnswers, correctAnswers) {
    const db = wx.cloud.database()
    const openid = app.globalData.openid
    
    try {
      const existing = await db.collection('wrong_books').where({
        _openid: openid,
        questionId: question._id,
        questionType: 'poem'
      }).get()
      
      if (existing.data.length > 0) {
        await db.collection('wrong_books').doc(existing.data[0]._id).update({
          data: {
            wrongCount: db.command.inc(1),
            lastWrongTime: db.serverDate(),
            userAnswer: userAnswers.join('|'),
            correctAnswer: correctAnswers.join('|')
          }
        })
      } else {
        await db.collection('wrong_books').add({
          data: {
           
            questionType: 'poem',
            questionId: question._id,
            questionContent: question.poemTitle,
            correctAnswer: correctAnswers.join('|'),
            userAnswer: userAnswers.join('|'),
            wrongCount: 1,
            grade: question.grade,
            lastWrongTime: db.serverDate(),
            createdAt: db.serverDate()
          }
        })
      }
    } catch (err) {
      console.error('更新错题本失败', err)
    }
  },

  toggleQuestionList() {
    this.setData({ showQuestionList: !this.data.showQuestionList })
  },
  
  goToQuestion(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    if (index === this.data.currentIndex) {
      this.toggleQuestionList()
      return
    }
    
    const targetQuestion = this.data.questions[index]
    this.setData({
      currentIndex: index,
      currentQuestion: targetQuestion,
      showAnswer: targetQuestion.isAnswered,
      showCorrectAnswers: targetQuestion.isAnswered,
      isFavorite: targetQuestion.isFavorite || false,
      startTime: Date.now(),
      showQuestionList: false,
      scrollTop: 0
    })
    
    this.initUserAnswers(targetQuestion)
    if (targetQuestion && targetQuestion.author) {
      this.loadPoetInfo(targetQuestion.author)
    }
  },

  prevQuestion() {
    if (this.data.currentIndex > 0) {
      this.goToQuestionByIndex(this.data.currentIndex - 1)
    } else {
      wx.showToast({ title: '已经是第一题了', icon: 'none' })
    }
  },

  nextQuestion() {
    if (!this.data.showAnswer && this.data.currentIndex === this.data.totalCount - 1) {
      wx.showToast({ title: '请先完成当前题目', icon: 'none' })
      return
    }
    
    if (this.data.currentIndex < this.data.totalCount - 1) {
      this.goToQuestionByIndex(this.data.currentIndex + 1)
    } else {
      if (!this.data.showAnswer) {
        wx.showToast({ title: '请先完成当前题目', icon: 'none' })
      }
    }
  },
  
  goToQuestionByIndex(index) {
    const targetQuestion = this.data.questions[index]
    this.setData({
      currentIndex: index,
      currentQuestion: targetQuestion,
      showAnswer: targetQuestion.isAnswered,
      showCorrectAnswers: targetQuestion.isAnswered,
      isFavorite: targetQuestion.isFavorite || false,
      startTime: Date.now(),
      scrollTop: 0
    })
    
    this.initUserAnswers(targetQuestion)
    if (targetQuestion && targetQuestion.author) {
      this.loadPoetInfo(targetQuestion.author)
    }
  },

  completeTask() {
    const allQuestionsAnswered = this.data.questions.every(q => q.isAnswered === true)
    
    if (!allQuestionsAnswered) {
      const uncompletedIndices = []
      this.data.questions.forEach((q, idx) => {
        if (!q.isAnswered) uncompletedIndices.push(idx + 1)
      })
      
      wx.showModal({
        title: '提示',
        content: `还有第 ${uncompletedIndices.join('、')} 题未完成，请先完成所有题目`,
        confirmText: '知道了',
        showCancel: false
      })
      return
    }
    
    const correctCount = this.data.questions.filter(q => q.isCorrect).length
    const totalCount = this.data.totalCount
    const wrongCount = totalCount - correctCount
    
    wx.cloud.callFunction({
      name: 'submitAnswer',
      data: {
        taskType: 'poem',
        completed: true,
        date: new Date().toISOString().split('T')[0],
        correctCount: correctCount,
        totalCount: totalCount,
        wrongCount: wrongCount,
        grade: this.data.grade
      }
    }).then(res => {
      wx.hideLoading()
      
      let message = `你完成了诗词挑战！\n答对：${correctCount}题\n答错：${wrongCount}题\n正确率：${Math.round(correctCount / totalCount * 100)}%`
      
      if (res.result && res.result.data && res.result.data.rewardEarned) {
        message += `\n\n✨ +10积分奖励！`
      } else if (res.result && res.result.data && !res.result.data.rewardEarned) {
        message += `\n\n📌 今日已完成过该任务，不再获得积分`
      }
      
      wx.showModal({
        title: '🎉 挑战完成',
        content: message,
        confirmText: '返回首页',
        cancelText: '查看错题',
        success: (res) => {
          if (res.confirm) {
            wx.navigateBack()
          } else if (res.cancel) {
            wx.navigateTo({
              url: '/packageUser/wrong-book/wrong-book?type=poem'
            })
          }
        }
      })
    }).catch(err => {
      wx.hideLoading()
      console.error('提交失败', err)
      
      wx.showModal({
        title: '🎉 挑战完成',
        content: `答对：${correctCount}题\n答错：${wrongCount}题\n正确率：${Math.round(correctCount / totalCount * 100)}%`,
        confirmText: '返回首页',
        cancelText: '查看错题',
        success: (res) => {
          if (res.confirm) {
            wx.navigateBack()
          } else if (res.cancel) {
            wx.navigateTo({
              url: '/packageUser/wrong-book/wrong-book?type=poem'
            })
          }
        }
      })
    })
  },

  loadPoetInfo(author) {
    if (!author) {
      this.setDefaultPoetInfo('佚名')
      return
    }
    
    wx.cloud.callFunction({
      name: 'getPoetInfo',
      data: { poetName: author },
      success: res => {
        if (res.result && res.result.code === 200 && res.result.data) {
          this.setData({ poetInfo: res.result.data })
        } else {
          this.setDefaultPoetInfo(author)
        }
      },
      fail: err => {
        console.error('加载作者信息失败', err)
        this.setDefaultPoetInfo(author)
      }
    })
  },

  setDefaultPoetInfo(author) {
    const defaultPoets = {
      '李白': {
        name: '李白',
        dynasty: '唐代',
        intro: '李白（701年－762年），字太白，号青莲居士，唐代伟大的浪漫主义诗人，被后人誉为"诗仙"。',
        lifeStory: [
          { year: '701年', desc: '出生于碎叶城' },
          { year: '724年', desc: '辞亲远游' },
          { year: '742年', desc: '供奉翰林' },
          { year: '762年', desc: '病逝于当涂' }
        ]
      },
      '杜甫': {
        name: '杜甫',
        dynasty: '唐代',
        intro: '杜甫（712年－770年），字子美，号少陵野老，唐代伟大的现实主义诗人。',
        lifeStory: [
          { year: '712年', desc: '生于河南巩县' },
          { year: '746年', desc: '困居长安十年' },
          { year: '759年', desc: '入蜀，建草堂' },
          { year: '770年', desc: '病逝' }
        ]
      },
      '王之涣': {
        name: '王之涣',
        dynasty: '唐代',
        intro: '王之涣（688年—742年），字季凌，唐代著名诗人，以边塞诗闻名。',
        lifeStory: [
          { year: '688年', desc: '生于绛州' },
          { year: '722年', desc: '任衡水主簿' },
          { year: '742年', desc: '病逝于文安县尉任上' }
        ]
      }
    }
    
    this.setData({ 
      poetInfo: defaultPoets[author] || {
        name: author,
        dynasty: '唐代',
        intro: `${author}是唐代著名诗人。`,
        lifeStory: [{ year: '生卒年不详', desc: `${author}是唐代诗人。` }]
      }
    })
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    this.setData({ currentTab: tab })
  },

  previewImage() {
    if (this.data.currentQuestion && this.data.currentQuestion.imageUrl) {
      wx.previewImage({
        urls: [this.data.currentQuestion.imageUrl]
      })
    }
  },

  loadLocalQuestions() {
    const localQuestions = [
      {
        _id: 'local_poem_1',
        grade: 1,
        poemTitle: '静夜思',
        author: '李白',
        dynasty: '唐代',
        poemLines: ["床前______，疑是地上霜。", "举头望明月，低头思故乡。"],
        answers: ["明月光"],
        fullContent: '床前明月光，疑是地上霜。举头望明月，低头思故乡。',
        explain: '这首诗写的是在寂静的月夜思念家乡的感受。',
        imageUrl: ''
      },
      {
        _id: 'local_poem_2',
        grade: 2,
        poemTitle: '登鹳雀楼',
        author: '王之涣',
        dynasty: '唐代',
        poemLines: ["白日依山尽，黄河______。", "欲穷______，更上一层楼。"],
        answers: ["入海流", "千里目"],
        fullContent: '白日依山尽，黄河入海流。欲穷千里目，更上一层楼。',
        explain: '这首诗写诗人登楼所见，表达了积极进取的精神。',
        imageUrl: ''
      }
    ]
    
    const enhancedQuestions = localQuestions.map(q => ({
      ...q,
      userAnswers: [],
      isAnswered: false,
      isCorrect: false,
      answerTime: null,
      isFavorite: false
    }))
    
    const questionList = enhancedQuestions.map((q, idx) => ({
      index: idx,
      title: q.poemTitle,
      author: q.author,
      isAnswered: q.isAnswered,
      isCorrect: q.isCorrect
    }))
    
    this.setData({
      questions: enhancedQuestions,
      totalCount: enhancedQuestions.length,
      currentQuestion: enhancedQuestions[0],
      questionList: questionList,
      loading: false
    })
    
    this.initUserAnswers(enhancedQuestions[0])
    if (enhancedQuestions[0] && enhancedQuestions[0].author) {
      this.loadPoetInfo(enhancedQuestions[0].author)
    }
  },

  onShareAppMessage() {
    return {
      title: `诗词挑战 · 《${this.data.currentQuestion?.poemTitle || '古诗词'}》`,
      path: `/pages/task-poem/task-poem?grade=${this.data.grade}`
    }
  }
})