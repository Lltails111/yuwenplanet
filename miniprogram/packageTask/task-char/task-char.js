// pages/task-char/task-char.js
const app = getApp()

Page({
  data: {
    grade: 1,
    loading: true,
    questions: [],
    currentIndex: 0,
    currentQuestion: null,
    totalCount: 10,
    
    // 选题相关
    showQuestionList: false,
    questionList: [],
    
    // 形近字相关
    characters: [],           
    currentChar: '',          
    currentUserWord: [],      
    currentAvailableBlocks: [],
    maxWordLength: 4,
    
    // 状态
    showAnswer: false,
    completedCount: 0,
    progressPercent: 0,
    showCompleteBtn: false,
    allCompleted: false,
    allQuestionsAnswered: false,
    
    // 收藏相关
    isFavorite: false,
    
    // 答题结果
    isCorrect: false,
    wrongQuestions: [],
    correctCount: 0,
    
    // 计时
    startTime: 0,
    scrollTop: 0
  },

  onLoad(options) {
    const grade = parseInt(options.grade) || 1
    this.setData({ grade, startTime: Date.now() })
    this.loadQuestions()
  },

  // 加载题目
  loadQuestions() {
    this.setData({ loading: true })
    
    wx.cloud.callFunction({
      name: 'getCharQuestions',
      data: {
        grade: this.data.grade,
        count: 10
      },
      success: res => {
        if (res.result && res.result.code === 200 && res.result.data && res.result.data.length > 0) {
          this.processQuestions(res.result.data)
        } else {
          this.setData({ loading: false })
          wx.showToast({ title: '暂无题目数据', icon: 'none' })
        }
      },
      fail: err => {
        console.error('加载题目失败', err)
        this.setData({ loading: false })
        wx.showToast({ title: '加载失败，请重试', icon: 'none' })
      }
    })
  },

  // 处理题目数据
  processQuestions(questions) {
    const colors = ['#ff9f4b', '#4facfe', '#a18cd1', '#fbc2eb', '#43e97b', '#f5576c']
    
    const enhancedQuestions = questions.map((q, qIdx) => {
      // 修复：确保 characters 和 allBlocks 存在
      const characters = (q.characters || []).map((c, idx) => ({
        ...c,
        char: c.char || '',
        correctWord: c.correctWord || '',
        color: colors[idx % colors.length],
        completed: false,
        userWord: [],
        userWordStr: '',
        isCorrect: false
      }))
      
      return {
        ...q,
        _id: q._id || `temp_${Date.now()}_${qIdx}`,
        characters,
        allBlocks: q.allBlocks || [],
        isAnswered: false,
        isCorrect: false,
        answerTime: null,
        correctCount: 0,
        showCompleteBtn: false,
        isFavorite: false
      }
    })
    
    const questionList = enhancedQuestions.map((q, idx) => ({
      index: idx,
      title: (q.characters || []).map(c => c.char).join(' vs '),
      isAnswered: q.isAnswered || false
    }))
    
    this.setData({
      questions: enhancedQuestions,
      totalCount: enhancedQuestions.length,
      currentQuestion: enhancedQuestions[0],
      questionList,
      loading: false
    })
    
    this.initQuestion(enhancedQuestions[0])
  },

  // 初始化当前题目
  initQuestion(question) {
    // 修复：确保 characters 存在
    const characters = (question.characters || []).map(c => ({ ...c }))
    const completedCount = characters.filter(c => c.completed).length
    const progressPercent = characters.length > 0 ? (completedCount / characters.length * 100) : 0
    
    const allCompleted = characters.every(c => c.completed)
    const firstUncompleted = characters.find(c => !c.completed)
    const currentChar = firstUncompleted ? firstUncompleted.char : ''
    
    let currentUserWord = []
    let currentAvailableBlocks = []
    
    if (currentChar) {
      const currentCharData = characters.find(c => c.char === currentChar)
      currentUserWord = currentCharData.userWord || []
      
      const usedChars = []
      characters.forEach(c => {
        if (c.completed && c.userWord) {
          usedChars.push(...c.userWord)
        } else if (c.char === currentChar && currentUserWord) {
          usedChars.push(...currentUserWord)
        }
      })
      
      // 修复：确保 allBlocks 存在
      const allBlocks = question.allBlocks || []
      currentAvailableBlocks = allBlocks.map(block => ({
        char: block.char,
        origin: block.origin || '',
        used: usedChars.includes(block.char)
      }))
      
      const unusedBlocks = currentAvailableBlocks.filter(b => !b.used)
      for (let i = unusedBlocks.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [unusedBlocks[i], unusedBlocks[j]] = [unusedBlocks[j], unusedBlocks[i]]
      }
      
      const usedBlocks = currentAvailableBlocks.filter(b => b.used)
      currentAvailableBlocks = [...usedBlocks, ...unusedBlocks]
    }
    
    const showCompleteBtn = question.showCompleteBtn || false
    const showAnswer = question.isAnswered || false
    const isFavorite = question.isFavorite || false
    const allQuestionsAnswered = this.data.questions ? this.data.questions.every(q => q.isAnswered === true) : false
    
    this.setData({
      characters,
      currentChar,
      currentUserWord,
      currentAvailableBlocks,
      completedCount,
      progressPercent,
      showAnswer,
      showCompleteBtn,
      allCompleted,
      isFavorite,
      allQuestionsAnswered,
      maxWordLength: 4,
      scrollTop: 0
    })
  },

  getCharCompleted(char) {
    const charData = this.data.characters.find(c => c.char === char)
    return charData ? charData.completed : false
  },

  selectChar(e) {
    const char = e.currentTarget.dataset.char
    const charData = this.data.characters.find(c => c.char === char)
    
    if (charData.completed) {
      wx.showToast({ title: '这个词已完成组词', icon: 'none' })
      return
    }
    
    if (this.data.showAnswer) return
    
    if (this.data.currentChar) {
      this.saveCurrentCharProgress()
    }
    
    const currentCharData = this.data.characters.find(c => c.char === char)
    const currentUserWord = currentCharData.userWord || []
    
    const usedChars = []
    this.data.characters.forEach(c => {
      if (c.completed && c.userWord) {
        usedChars.push(...c.userWord)
      } else if (c.char === char && currentUserWord) {
        usedChars.push(...currentUserWord)
      }
    })
    
    const allBlocks = this.data.currentQuestion.allBlocks || []
    let currentAvailableBlocks = allBlocks.map(block => ({
      char: block.char,
      origin: block.origin || '',
      used: usedChars.includes(block.char)
    }))
    
    const unusedBlocks = currentAvailableBlocks.filter(b => !b.used)
    for (let i = unusedBlocks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [unusedBlocks[i], unusedBlocks[j]] = [unusedBlocks[j], unusedBlocks[i]]
    }
    
    const usedBlocks = currentAvailableBlocks.filter(b => b.used)
    currentAvailableBlocks = [...usedBlocks, ...unusedBlocks]
    
    this.setData({
      currentChar: char,
      currentUserWord,
      currentAvailableBlocks
    })
  },

  saveCurrentCharProgress() {
    const characters = [...this.data.characters]
    const index = characters.findIndex(c => c.char === this.data.currentChar)
    if (index !== -1 && !characters[index].completed) {
      characters[index].userWord = [...this.data.currentUserWord]
      characters[index].userWordStr = this.data.currentUserWord.join('')
      this.setData({ characters })
      
      const questions = [...this.data.questions]
      questions[this.data.currentIndex].characters = characters
      this.setData({ questions })
    }
  },

  selectBlock(e) {
    if (this.data.showAnswer) return
    if (!this.data.currentChar) {
      wx.showToast({ title: '请先点击上方形近字', icon: 'none' })
      return
    }
    
    const blockIndex = e.currentTarget.dataset.index
    const block = this.data.currentAvailableBlocks[blockIndex]
    
    if (!block) return
    if (block.used) return
    
    if (this.data.currentUserWord.length >= this.data.maxWordLength) {
      wx.showToast({ title: `词语长度不能超过${this.data.maxWordLength}个字`, icon: 'none' })
      return
    }
    
    const currentUserWord = [...this.data.currentUserWord, block.char]
    const currentAvailableBlocks = [...this.data.currentAvailableBlocks]
    currentAvailableBlocks[blockIndex] = { ...block, used: true }
    
    this.setData({ currentUserWord, currentAvailableBlocks })
  },

  removeLastChar() {
    if (this.data.currentUserWord.length === 0) return
    
    const lastChar = this.data.currentUserWord[this.data.currentUserWord.length - 1]
    const currentUserWord = this.data.currentUserWord.slice(0, -1)
    const currentAvailableBlocks = [...this.data.currentAvailableBlocks]
    
    for (let i = currentAvailableBlocks.length - 1; i >= 0; i--) {
      if (currentAvailableBlocks[i] && currentAvailableBlocks[i].char === lastChar && currentAvailableBlocks[i].used) {
        currentAvailableBlocks[i] = { ...currentAvailableBlocks[i], used: false }
        break
      }
    }
    
    this.setData({ currentUserWord, currentAvailableBlocks })
  },

  clearCurrentWord() {
    const currentAvailableBlocks = [...this.data.currentAvailableBlocks]
    
    for (let i = 0; i < currentAvailableBlocks.length; i++) {
      if (this.data.currentUserWord.includes(currentAvailableBlocks[i].char)) {
        currentAvailableBlocks[i] = { ...currentAvailableBlocks[i], used: false }
      }
    }
    
    this.setData({ 
      currentUserWord: [], 
      currentAvailableBlocks 
    })
  },

  confirmCurrentWord() {
    if (this.data.currentUserWord.length === 0) {
      wx.showToast({ title: '请先组词', icon: 'none' })
      return
    }
    
    const currentWord = this.data.currentUserWord.join('')
    const currentCharData = this.data.characters.find(c => c.char === this.data.currentChar)
    // 修复：确保 correctWord 存在，空字符串表示没有正确答案
    const correctWord = currentCharData.correctWord || ''
    const isCorrect = currentWord === correctWord
    
    if (!isCorrect && correctWord) {
      wx.showToast({ title: `「${correctWord}」才是正确的`, icon: 'none', duration: 2000 })
    } else if (!correctWord) {
      wx.showToast({ title: '组词已保存', icon: 'success', duration: 1000 })
    }
    
    const characters = [...this.data.characters]
    const index = characters.findIndex(c => c.char === this.data.currentChar)
    characters[index].completed = true
    characters[index].userWord = [...this.data.currentUserWord]
    characters[index].userWordStr = currentWord
    characters[index].isCorrect = isCorrect || !correctWord
    
    const completedCount = characters.filter(c => c.completed).length
    const progressPercent = characters.length > 0 ? (completedCount / characters.length * 100) : 0
    
    const nextUncompleted = characters.find(c => !c.completed)
    
    this.setData({
      characters,
      completedCount,
      progressPercent,
      currentChar: nextUncompleted ? nextUncompleted.char : '',
      currentUserWord: [],
      currentAvailableBlocks: []
    })
    
    const questions = [...this.data.questions]
    questions[this.data.currentIndex].characters = characters
    this.setData({ questions })
    
    if (nextUncompleted) {
      this.initNextCharBlocks(nextUncompleted.char)
    }
    
    const allCompleted = characters.every(c => c.completed)
    if (allCompleted && !this.data.showAnswer) {
      this.setData({ allCompleted: true })
      this.autoSubmit()
    }
  },

  initNextCharBlocks(nextChar) {
    const usedChars = []
    this.data.characters.forEach(c => {
      if (c.completed && c.userWord) {
        usedChars.push(...c.userWord)
      }
    })
    
    const allBlocks = this.data.currentQuestion.allBlocks || []
    let currentAvailableBlocks = allBlocks.map(block => ({
      char: block.char,
      origin: block.origin || '',
      used: usedChars.includes(block.char)
    }))
    
    const unusedBlocks = currentAvailableBlocks.filter(b => !b.used)
    for (let i = unusedBlocks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [unusedBlocks[i], unusedBlocks[j]] = [unusedBlocks[j], unusedBlocks[i]]
    }
    
    const usedBlocks = currentAvailableBlocks.filter(b => b.used)
    currentAvailableBlocks = [...usedBlocks, ...unusedBlocks]
    
    this.setData({ currentAvailableBlocks })
  },

  autoSubmit() {
    const allCompleted = this.data.characters.every(c => c.completed)
    if (!allCompleted) return
    
    let allCorrect = true
    const userAnswersMap = {}
    const correctAnswersMap = {}
    
    for (let char of this.data.characters) {
      userAnswersMap[char.char] = char.userWordStr
      correctAnswersMap[char.char] = char.correctWord
      if (char.userWordStr !== char.correctWord) {
        allCorrect = false
      }
    }
    
    const isCorrect = allCorrect
    let correctCount = this.data.correctCount
    if (isCorrect) correctCount++
    
    const questions = [...this.data.questions]
    const currentQ = questions[this.data.currentIndex]
    currentQ.characters = this.data.characters.map(c => ({ ...c }))
    currentQ.isAnswered = true
    currentQ.isCorrect = isCorrect
    currentQ.answerTime = Date.now()
    currentQ.correctCount = correctCount
    
    const questionList = this.data.questionList.map((q, idx) => {
      if (idx === this.data.currentIndex) {
        return { ...q, isAnswered: true }
      }
      return q
    })
    
    const isLastQuestion = this.data.currentIndex === this.data.totalCount - 1
    const showCompleteBtn = isLastQuestion
    currentQ.showCompleteBtn = showCompleteBtn
    
    const allQuestionsAnswered = this.data.questions.every(q => q.isAnswered === true)
    
    this.setData({
      questions,
      questionList,
      showAnswer: true,
      isCorrect,
      correctCount,
      showCompleteBtn,
      allQuestionsAnswered
    })
    
    this.recordAnswer(isCorrect, userAnswersMap, correctAnswersMap, (Date.now() - this.data.startTime) / 1000)
    
    if (!isCorrect) {
      this.recordWrongQuestion(userAnswersMap, correctAnswersMap)
    }
  },

  // 收藏功能
  toggleFavorite() {
    const openid = app.globalData.openid
    if (!openid || openid.startsWith('temp_')) {
      wx.showModal({
        title: '提示',
        content: '请先登录后再收藏',
        confirmText: '去登录',
        success: (res) => {
          if (res.confirm && app.wxLogin) app.wxLogin()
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
    const openid = app.globalData.openid
    const currentQ = this.data.currentQuestion
    
    wx.showLoading({ title: '收藏中...' })
    
    db.collection('favorites').add({
      data: {
      
        questionId: currentQ._id,
        questionType: 'char',
        content: (currentQ.characters || []).map(c => `${c.char}(${c.correctWord})`).join('、'),
        characters: currentQ.characters,
        explain: currentQ.explain || '',
        grade: currentQ.grade || this.data.grade,
        createTime: db.serverDate(),
        source: 'char_task'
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
      _openid: openid,
      questionId: currentQ._id,
      questionType: 'char'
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

  // 完成挑战
  completeChallenge() {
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
    
    const totalCount = this.data.totalCount
    const correctCount = this.data.correctCount
    const wrongCount = totalCount - correctCount
    wx.cloud.callFunction({
      name: 'submitAnswer',
      data: {
        taskType: 'char',           // 关键：使用 taskType 而不是 questionType
        completed: true,            // 关键：标记任务完成
        date: new Date().toISOString().split('T')[0],
        correctCount: correctCount,
        totalCount: totalCount,
        wrongCount: wrongCount,
        grade: this.data.grade
      }
    }).then(res => {
      wx.hideLoading()
      
      let message = `你完成了形近字挑战！\n答对：${correctCount}题\n答错：${wrongCount}题\n正确率：${Math.round(correctCount / totalCount * 100)}%`
      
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
              url: '/packageUser/wrong-book/wrong-book?type=char'
            })
          }
        }
      })
    }).catch(err => {
      wx.hideLoading()
      console.error('提交失败', err)
      
      // 降级：即使网络失败也显示完成信息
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
              url: '/packageUser/wrong-book/wrong-book?type=char'
            })
          }
        }
      })
    })
  },

  // 下一题
  nextQuestion() {
    if (!this.data.showAnswer && this.data.currentIndex === this.data.totalCount - 1) {
      wx.showToast({ title: '请先完成当前题目', icon: 'none' })
      return
    }
    
    if (this.data.currentIndex < this.data.totalCount - 1) {
      const nextIndex = this.data.currentIndex + 1
      const nextQuestion = this.data.questions[nextIndex]
      
      this.setData({
        currentIndex: nextIndex,
        currentQuestion: nextQuestion,
        showAnswer: nextQuestion.isAnswered || false,
        startTime: Date.now(),
        showCompleteBtn: nextQuestion.showCompleteBtn || false,
        isFavorite: nextQuestion.isFavorite || false,
        scrollTop: 0
      })
      
      this.initQuestion(nextQuestion)
    } else {
      if (!this.data.showAnswer) {
        wx.showToast({ title: '请先完成当前题目', icon: 'none' })
      }
    }
  },

  // 上一题
  prevQuestion() {
    if (this.data.currentIndex > 0) {
      const targetQuestion = this.data.questions[this.data.currentIndex - 1]
      this.setData({
        currentIndex: this.data.currentIndex - 1,
        currentQuestion: targetQuestion,
        showAnswer: targetQuestion.isAnswered || false,
        startTime: Date.now(),
        showCompleteBtn: targetQuestion.showCompleteBtn || false,
        isFavorite: targetQuestion.isFavorite || false,
        scrollTop: 0
      })
      this.initQuestion(targetQuestion)
    } else {
      wx.showToast({ title: '已经是第一题了', icon: 'none' })
    }
  },

  // 跳转到指定题目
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
      showAnswer: targetQuestion.isAnswered || false,
      startTime: Date.now(),
      showQuestionList: false,
      showCompleteBtn: targetQuestion.showCompleteBtn || false,
      isFavorite: targetQuestion.isFavorite || false,
      scrollTop: 0
    })
    
    this.initQuestion(targetQuestion)
  },

  // 切换题目列表
  toggleQuestionList() {
    this.setData({ showQuestionList: !this.data.showQuestionList })
  },

  // 记录答题
  recordAnswer(isCorrect, userAnswersMap, correctAnswersMap, timeSpent) {
    const currentQ = this.data.currentQuestion
    
    wx.cloud.callFunction({
      name: 'submitAnswer',
      data: {
        questionType: 'char',
        questionId: currentQ._id,
        userAnswer: JSON.stringify(userAnswersMap),
        isCorrect: isCorrect,
        timeSpent: timeSpent,
        grade: this.data.grade
      }
    }).catch(err => console.error('记录答题失败', err))
  },

  // 记录错题
  recordWrongQuestion(userAnswersMap, correctAnswersMap) {
    const currentQ = this.data.currentQuestion
    const db = wx.cloud.database()
    const openid = app.globalData.openid
    
    if (!openid || openid.startsWith('temp_')) return
    
    const wrongDetails = []
    for (let char of this.data.characters) {
      if (userAnswersMap[char.char] !== correctAnswersMap[char.char]) {
        wrongDetails.push({
          char: char.char,
          userAnswer: userAnswersMap[char.char],
          correctAnswer: correctAnswersMap[char.char]
        })
      }
    }
    
    db.collection('wrong_books').where({
      questionId: currentQ._id,
      questionType: 'char'
    }).get().then(existing => {
      if (existing.data.length > 0) {
        return db.collection('wrong_books').doc(existing.data[0]._id).update({
          data: {
            wrongCount: db.command.inc(1),
            lastWrongTime: db.serverDate(),
            userAnswer: JSON.stringify(userAnswersMap),
            wrongDetails: JSON.stringify(wrongDetails)
          }
        })
      } else {
        return db.collection('wrong_books').add({
          data: {
            questionType: 'char',
            questionId: currentQ._id,
            questionContent: (this.data.characters || []).map(c => c.char).join('、'),
            correctAnswer: JSON.stringify(correctAnswersMap),
            userAnswer: JSON.stringify(userAnswersMap),
            wrongDetails: JSON.stringify(wrongDetails),
            wrongCount: 1,
            grade: currentQ.grade || this.data.grade,
            lastWrongTime: db.serverDate(),
            createdAt: db.serverDate()
          }
        })
      }
    }).catch(err => console.error('记录错题失败', err))
  },

  // 分享
  onShareAppMessage() {
    const chars = (this.data.characters || []).map(c => c.char).join(' vs ')
    return {
      title: `形近字挑战 · ${chars}`,
      path: `/pages/task-char/task-char?grade=${this.data.grade}`
    }
  }
})