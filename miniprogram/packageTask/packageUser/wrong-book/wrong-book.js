// pages/wrong-book/wrong-book.js
const app = getApp()

Page({
  data: {
    loading: true,
    currentTab: 'char',        // char/pinyin/poem
    wrongList: [],
    
    // 各类型数量
    charCount: 0,
    pinyinCount: 0,
    poemCount: 0
  },

  onLoad(options) {
    const pages = getCurrentPages()
    console.log('页面栈长度:', pages.length)
    console.log('上一页:', pages[pages.length - 2]?.route)
    // 如果从其他页面传入了类型，则切换到对应标签页
    if (options.type) {
      this.setData({ currentTab: options.type })
    }
    this.loadWrongBook()
  },

  onShow() {
    this.loadWrongBook()
  },

  // 加载错题本
  loadWrongBook() {
    this.setData({ loading: true })
    
    wx.cloud.callFunction({
      name: 'getWrongBook',
      data: {
        questionType: this.data.currentTab,
        page: 1,
        pageSize: 100
      },
      success: res => {
        if (res.result && res.result.code === 200) {
          const wrongList = res.result.data.list || []
          // 格式化时间
          const formattedList = wrongList.map(item => ({
            ...item,
            lastWrongTime: this.formatTime(item.lastWrongTime),
            userAnswer: this.formatAnswer(item.questionType, item.userAnswer),
            correctAnswer: this.formatAnswer(item.questionType, item.correctAnswer)
          }))
          
          this.setData({
            wrongList: formattedList,
            charCount: res.result.data.charCount || 0,
            pinyinCount: res.result.data.pinyinCount || 0,
            poemCount: res.result.data.poemCount || 0,
            loading: false
          })
        } else {
          this.setData({ loading: false })
          this.loadLocalWrongBook()
        }
      },
      fail: err => {
        console.error('加载错题本失败', err)
        this.setData({ loading: false })
        this.loadLocalWrongBook()
      }
    })
  },

  // 本地备用数据（演示用）
  loadLocalWrongBook() {
    const mockWrongList = {
      char: [],
      pinyin: [],
      poem: []
    }
    
    const currentList = mockWrongList[this.data.currentTab] || []
    
    this.setData({
      wrongList: currentList,
      charCount: mockWrongList.char.length,
      pinyinCount: mockWrongList.pinyin.length,
      poemCount: mockWrongList.poem.length,
      loading: false
    })
  },

  // 格式化时间
  formatTime(date) {
    if (!date) return '未知'
    try {
      const d = new Date(date)
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      const hours = String(d.getHours()).padStart(2, '0')
      const minutes = String(d.getMinutes()).padStart(2, '0')
      return `${year}-${month}-${day} ${hours}:${minutes}`
    } catch (e) {
      return String(date).substring(0, 16)
    }
  },

  // 格式化答案显示
  formatAnswer(questionType, answer) {
    if (!answer) return ''
    
    try {
      if (questionType === 'char') {
        const parsed = JSON.parse(answer)
        if (typeof parsed === 'object') {
          return Object.values(parsed).join('、')
        }
        return answer
      } else if (questionType === 'poem') {
        return answer.replace(/\|/g, '、')
      }
      return answer
    } catch (e) {
      return answer
    }
  },

  // 切换标签页
  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === this.data.currentTab) return
    
    this.setData({
      currentTab: tab,
      loading: true,
      wrongList: []
    })
    
    this.loadWrongBook()
  },

  // 重新练习
  rePractice(e) {
    const item = e.currentTarget.dataset.item
    
    let url = ''
    switch (item.questionType) {
      case 'char':
        url = `/packageTask/task-char/task-char?grade=${item.grade || 1}&mode=review&id=${item.questionId}`
        break
      case 'pinyin':
        url = `/packageTask/task-pinyin/task-pinyin?grade=${item.grade || 1}&mode=review&id=${item.questionId}`
        break
      case 'poem':
        url = `/packageTask/task-poem/task-poem?grade=${item.grade || 1}&mode=review&id=${item.questionId}`
        break
      default:
        return
    }
    
    wx.navigateTo({
      url: url,
      fail: (err) => {
        console.error('跳转失败', err)
        wx.showToast({
          title: '页面加载失败',
          icon: 'none'
        })
      }
    })
  },

  // 跳转到挑战页面（从空状态）
  goToTask() {
    let url = ''
    switch (this.data.currentTab) {
      case 'char':
        url = `/packageTask/task-char/task-char?grade=1`
        break
      case 'pinyin':
        url = `/packageTask/task-pinyin/task-pinyin?grade=1`
        break
      case 'poem':
        url = `/packageTask/task-poem/task-poem?grade=1`
        break
      default:
        url = `/packageTask/task-char/task-char?grade=1`
    }
    
    wx.navigateTo({
      url: url
    })
  },

  // 移除单条错题
  removeWrong(e) {
    const id = e.currentTarget.dataset.id
    
    wx.showModal({
      title: '确认移除',
      content: '确定要将这道题从错题本中移除吗？',
      success: (res) => {
        if (res.confirm) {
          wx.cloud.callFunction({
            name: 'removeWrongBook',
            data: { wrongId: id },
            success: () => {
              wx.showToast({
                title: '移除成功',
                icon: 'success'
              })
              this.loadWrongBook()
            },
            fail: () => {
              const newList = this.data.wrongList.filter(item => item._id !== id)
              this.setData({ wrongList: newList })
              this.updateCounts()
              wx.showToast({
                title: '移除成功',
                icon: 'success'
              })
            }
          })
        }
      }
    })
  },

  // 清空全部错题
  deleteAllWrong() {
    if (this.data.wrongList.length === 0) return
    
    wx.showModal({
      title: '确认清空',
      content: `确定要清空「${this.getTabName()}」分类下的所有错题吗？`,
      confirmColor: '#f56c6c',
      success: (res) => {
        if (res.confirm) {
          wx.cloud.callFunction({
            name: 'clearWrongBook',
            data: { questionType: this.data.currentTab },
            success: () => {
              wx.showToast({
                title: '清空成功',
                icon: 'success'
              })
              this.loadWrongBook()
            },
            fail: () => {
              this.setData({ wrongList: [] })
              this.updateCounts()
              wx.showToast({
                title: '清空成功',
                icon: 'success'
              })
            }
          })
        }
      }
    })
  },

  // 获取当前标签页名称
  getTabName() {
    const names = {
      char: '形近字',
      pinyin: '拼音',
      poem: '古诗词'
    }
    return names[this.data.currentTab] || '错题'
  },

  // 更新各类型数量
  updateCounts() {
    const counts = {
      char: this.data.currentTab === 'char' ? this.data.wrongList.length : this.data.charCount,
      pinyin: this.data.currentTab === 'pinyin' ? this.data.wrongList.length : this.data.pinyinCount,
      poem: this.data.currentTab === 'poem' ? this.data.wrongList.length : this.data.poemCount
    }
    this.setData(counts)
  },


  // 分享
  onShareAppMessage() {
    return {
      title: '我的错题本 - 每日语文星球',
      path: '/packageUser/wrong-book/wrong-book'
    }
  }
})