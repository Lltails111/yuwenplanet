// pages/task-pinyin/task-pinyin.js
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
    
    // 选项相关
    letters: ['A', 'B', 'C', 'D'],
    selectedOption: -1,
    correctIndex: 0,
    showAnswer: false,
    
    // 收藏相关
    isFavorite: false,
    
    // 答题状态
    isCorrect: false,
    wrongQuestions: [],
    correctCount: 0,
    showCompleteBtn: false,
    allQuestionsAnswered: false,  // 新增：所有题目是否都已完成
    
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
      name: 'getPinyinQuestions',
      data: {
        grade: this.data.grade,
        count: 10
      },
      success: res => {
        if (res.result && res.result.code === 200 && res.result.data && res.result.data.length > 0) {
          this.processQuestions(res.result.data)
        } else {
          this.loadLocalQuestions()
        }
      },
      fail: err => {
        console.error('加载题目失败', err)
        this.loadLocalQuestions()
      }
    })
  },

  // 处理题目数据
  processQuestions(questions) {
    const enhancedQuestions = questions.map(q => ({
      ...q,
      selectedOption: -1,
      isAnswered: false,
      isCorrect: false,
      answerTime: null,
      showCompleteBtn: false,
      isFavorite: false
    }))
    
    const questionList = enhancedQuestions.map((q, idx) => ({
      index: idx,
      title: q.word,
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
    const showCompleteBtn = question.showCompleteBtn || false
    const showAnswer = question.isAnswered || false
    
    this.setData({
      selectedOption: question.selectedOption !== undefined ? question.selectedOption : -1,
      correctIndex: question.correctIndex,
      showAnswer,
      isCorrect: question.isCorrect || false,
      showCompleteBtn,
      isFavorite: question.isFavorite || false,
      scrollTop: 0
    })
  },

  // 选择选项
  selectOption(e) {
    if (this.data.showAnswer) return
    
    const index = e.currentTarget.dataset.index
    this.setData({ selectedOption: index })
  },

  // 切换收藏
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

  // 添加收藏
  addFavorite() {
    const db = wx.cloud.database()
    const currentQ = this.data.currentQuestion
    
    wx.showLoading({ title: '收藏中...' })
    
    db.collection('favorites').add({
      data: {
        questionId: currentQ._id,
        questionType: 'pinyin',
        word: currentQ.word,
        correctPinyin: currentQ.correctPinyin,
        explain: currentQ.explain,
        grade: currentQ.grade,
        createTime: db.serverDate(),
        source: 'pinyin_task'
      }
    }).then(() => {
      wx.hideLoading()
      
      const questions = [...this.data.questions]
      questions[this.data.currentIndex].isFavorite = true
      
      this.setData({
        questions,
        isFavorite: true
      })
      wx.showToast({ title: '收藏成功', icon: 'success' })
    }).catch(err => {
      wx.hideLoading()
      console.error('收藏失败', err)
      wx.showToast({ title: '收藏失败', icon: 'none' })
    })
  },

  // 取消收藏
  removeFavorite() {
    const db = wx.cloud.database()
    const openid = app.globalData.openid
    const currentQ = this.data.currentQuestion
    
    wx.showLoading({ title: '取消中...' })
    
    db.collection('favorites').where({
    
      questionId: currentQ._id,
      questionType: 'pinyin'
    }).get().then(res => {
      if (res.data.length > 0) {
        return db.collection('favorites').doc(res.data[0]._id).remove()
      }
    }).then(() => {
      wx.hideLoading()
      
      const questions = [...this.data.questions]
      questions[this.data.currentIndex].isFavorite = false
      
      this.setData({
        questions,
        isFavorite: false
      })
      wx.showToast({ title: '已取消收藏', icon: 'success' })
    }).catch(err => {
      wx.hideLoading()
      console.error('取消收藏失败', err)
      wx.showToast({ title: '操作失败', icon: 'none' })
    })
  },

  // 提交答案
  submitAnswer() {
    if (this.data.selectedOption === -1) {
      wx.showToast({ title: '请选择一个答案', icon: 'none' })
      return
    }
    
    const timeSpent = (Date.now() - this.data.startTime) / 1000
    const isCorrect = this.data.selectedOption === this.data.correctIndex
    
    const questions = [...this.data.questions]
    const currentQ = questions[this.data.currentIndex]
    currentQ.selectedOption = this.data.selectedOption
    currentQ.isAnswered = true
    currentQ.isCorrect = isCorrect
    currentQ.answerTime = Date.now()
    
    const questionList = this.data.questionList.map((q, idx) => {
      if (idx === this.data.currentIndex) {
        return { ...q, isAnswered: true }
      }
      return q
    })
    
    let correctCount = this.data.correctCount
    if (isCorrect) {
      correctCount++
    }
    
    const isLastQuestion = this.data.currentIndex === this.data.totalCount - 1
    const showCompleteBtn = isLastQuestion
    currentQ.showCompleteBtn = showCompleteBtn
    
    // 检查所有题目是否都已答题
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
    
    this.recordAnswer(isCorrect, timeSpent)
    
    if (!isCorrect) {
      this.recordWrongQuestion()
    }
  },

  completeChallenge() {
    const allQuestionsAnswered = this.data.questions.every(q => q.isAnswered === true)
    
    if (!allQuestionsAnswered) {
      // 找出未完成的题目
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
        taskType: 'pinyin',
        completed: true,
        date: new Date().toISOString().split('T')[0],
        correctCount: correctCount,
        totalCount: totalCount,
        wrongCount: wrongCount,
        grade: this.data.grade
      }
    }).then(res => {
      wx.hideLoading()
      
      let message = `你完成了拼音挑战！\n答对：${correctCount}题\n答错：${wrongCount}题\n正确率：${Math.round(correctCount / totalCount * 100)}%`
      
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
              url: '/packageUser/wrong-book/wrong-book?type=pinyin'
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
              url: '/packageUser/wrong-book/wrong-book?type=pinyin'
            })
          }
        }
      })
    })
  },

  // 下一题（增加完成检查）
  nextQuestion() {
    // 检查当前题目是否已答题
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
        selectedOption: nextQuestion.selectedOption !== undefined ? nextQuestion.selectedOption : -1,
        startTime: Date.now(),
        showCompleteBtn: nextQuestion.showCompleteBtn || false,
        isFavorite: nextQuestion.isFavorite || false,
        scrollTop: 0
      })
      
      this.initQuestion(nextQuestion)
    } else {
      // 已经是最后一题，检查是否已完成
      if (!this.data.showAnswer) {
        wx.showToast({ title: '请先完成当前题目', icon: 'none' })
      }
    }
  },

  // 记录答题
  recordAnswer(isCorrect, timeSpent) {
    const currentQ = this.data.currentQuestion
    
    wx.cloud.callFunction({
      name: 'submitAnswer',
      data: {
        questionType: 'pinyin',
        questionId: currentQ._id,
        userAnswer: this.data.selectedOption,
        isCorrect: isCorrect,
        timeSpent: timeSpent,
        grade: this.data.grade
      }
    })
  },

  // 记录错题
  async recordWrongQuestion() {
    const currentQ = this.data.currentQuestion
    const db = wx.cloud.database()
    const openid = app.globalData.openid
    
    const selectedAnswer = currentQ.options[this.data.selectedOption]
    const correctAnswer = currentQ.options[this.data.correctIndex]
    
    try {
      const existing = await db.collection('wrong_books').where({
       
        questionId: currentQ._id,
        questionType: 'pinyin'
      }).get()
      
      if (existing.data.length > 0) {
        await db.collection('wrong_books').doc(existing.data[0]._id).update({
          data: {
            wrongCount: db.command.inc(1),
            lastWrongTime: db.serverDate(),
            userAnswer: selectedAnswer
          }
        })
      } else {
        await db.collection('wrong_books').add({
          data: {
          
            questionType: 'pinyin',
            questionId: currentQ._id,
            questionContent: currentQ.word,
            correctAnswer: correctAnswer,
            userAnswer: selectedAnswer,
            wrongCount: 1,
            grade: currentQ.grade,
            lastWrongTime: db.serverDate(),
            createdAt: db.serverDate()
          }
        })
      }
    } catch (err) {
      console.error('记录错题失败', err)
    }
  },

  // 切换题目列表
  toggleQuestionList() {
    this.setData({ showQuestionList: !this.data.showQuestionList })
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
      selectedOption: targetQuestion.selectedOption !== undefined ? targetQuestion.selectedOption : -1,
      startTime: Date.now(),
      showQuestionList: false,
      showCompleteBtn: targetQuestion.showCompleteBtn || false,
      isFavorite: targetQuestion.isFavorite || false,
      scrollTop: 0
    })
    
    this.initQuestion(targetQuestion)
  },

  // 上一题
  prevQuestion() {
    if (this.data.currentIndex > 0) {
      const targetQuestion = this.data.questions[this.data.currentIndex - 1]
      this.setData({
        currentIndex: this.data.currentIndex - 1,
        currentQuestion: targetQuestion,
        showAnswer: targetQuestion.isAnswered || false,
        selectedOption: targetQuestion.selectedOption !== undefined ? targetQuestion.selectedOption : -1,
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

  // 本地备用数据
  loadLocalQuestions() {
    const localData = [
      {
        _id: 'local_1',
        grade: 1,
        word: '一行白鹭',
        options: ['yī háng bái lù', 'yī xíng bái lù', 'yì háng bái lù', 'yì xíng bái lù'],
        correctIndex: 0,
        correctPinyin: 'yī háng bái lù',
        explain: '“行”在这里指排列成行，读háng，不读xíng。',
        difficulty: 1
      },
      {
        _id: 'local_2',
        grade: 1,
        word: '音乐',
        options: ['yīn yuè', 'yīn lè', 'yīn yào', 'yīn luò'],
        correctIndex: 1,
        correctPinyin: 'yīn lè',
        explain: '“乐”在“音乐”中读lè，在“快乐”中也读lè。',
        difficulty: 1
      },
      {
        _id: 'local_3',
        grade: 2,
        word: '倔强',
        options: ['juè jiàng', 'jué jiàng', 'juè qiáng', 'jué qiáng'],
        correctIndex: 1,
        correctPinyin: 'jué jiàng',
        explain: '“倔强”读jué jiàng，不读juè qiáng。',
        difficulty: 2
      },
      {
        _id: 'local_4',
        grade: 2,
        word: '教室',
        options: ['jiào shì', 'jiào shǐ', 'jiào shī', 'jiào shí'],
        correctIndex: 0,
        correctPinyin: 'jiào shì',
        explain: '“室”读shì，第四声。',
        difficulty: 2
      },
      {
        _id: 'local_5',
        grade: 3,
        word: '一骑红尘',
        options: ['yī qí hóng chén', 'yī jì hóng chén', 'yī qì hóng chén', 'yī qí hóng chén'],
        correctIndex: 0,
        correctPinyin: 'yī qí hóng chén',
        explain: '“骑”在古诗中读qí，现代规范读音统一为qí。',
        difficulty: 3
      }
    ]
    
    const questions = []
    for (let i = 0; i < 10; i++) {
      const src = localData[i % localData.length]
      questions.push({
        ...src,
        _id: `${src._id}_${i}`,
        selectedOption: -1,
        isAnswered: false,
        isCorrect: false,
        answerTime: null,
        showCompleteBtn: false,
        isFavorite: false
      })
    }
    
    const questionList = questions.map((q, idx) => ({
      index: idx,
      title: q.word,
      isAnswered: q.isAnswered || false
    }))
    
    this.setData({
      questions,
      totalCount: questions.length,
      currentQuestion: questions[0],
      questionList,
      loading: false
    })
    
    this.initQuestion(questions[0])
  },

  // 分享
  onShareAppMessage() {
    return {
      title: `拼音挑战 · ${this.data.currentQuestion?.word || '易错拼音'}`,
      path: `/pages/task-pinyin/task-pinyin?grade=${this.data.grade}`
    }
  }
})