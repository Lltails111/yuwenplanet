// pages/home/home.js
const app = getApp()

Page({
  data: {
    grade: 1,
    currentDate: '',
    sentence: null,
    loadingSentence: true,
    taskStatus: {
      pinyin: false,
      char: false,
      poem: false
    },
    allTasksCompleted: false,
    todaySigned: false
  },

  onLoad(options) {
    // 获取年级
    let grade = 1
    if (options.grade) {
      grade = parseInt(options.grade)
    } else if (app.globalData.userInfo?.grade) {
      grade = app.globalData.userInfo.grade
    }
    
    this.setData({ grade })
    this.setCurrentDate()
    this.loadDailySentence()
    this.checkTaskStatus()
  },

  onShow() {
    // 刷新数据
    this.loadDailySentence()
    this.checkTaskStatus()
  },

  // 设置当前日期
  setCurrentDate() {
    const date = new Date()
    const year = date.getFullYear()
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
    const weekday = weekdays[date.getDay()]
    
    this.setData({
      currentDate: `${year}.${month}.${day} ${weekday}`
    })
  },

  // 加载每日好句
  loadDailySentence() {
    this.setData({ loadingSentence: true })
    
    wx.cloud.callFunction({
      name: 'getDailySentence',
      data: { grade: this.data.grade },
      success: res => {
        if (res.result && res.result.code === 200) {
          this.setData({
            sentence: res.result.data,
            loadingSentence: false
          })
        } else {
          this.setData({
            sentence: this.getDefaultSentence(),
            loadingSentence: false
          })
        }
      },
      fail: err => {
        console.error('获取好句失败', err)
        this.setData({
          sentence: this.getDefaultSentence(),
          loadingSentence: false
        })
      }
    })
  },

  // 获取默认句子
  getDefaultSentence() {
    const defaultSentences = {
      1: {
        category: '识字',
        content: '弯弯的月儿小小的船，小小的船儿两头尖。',
        _id: 'default_1'
      },
      2: {
        category: '写景',
        content: '秋天的枫叶像一团团燃烧的火焰，又像一只只火红的蝴蝶在空中翩翩起舞。',
        _id: 'default_2'
      },
      3: {
        category: '哲理',
        content: '少年易老学难成，一寸光阴不可轻。',
        _id: 'default_3'
      }
    }
    return defaultSentences[this.data.grade] || defaultSentences[1]
  },

  // 检查任务状态
  checkTaskStatus() {
    const openid = app.globalData.openid
    if (!openid) {
      this.setMockTaskStatus()
      return
    }
    
    wx.cloud.callFunction({
      name: 'checkTaskComplete',
      data: {},
      success: res => {
        if (res.result && res.result.code === 200) {
          const { taskStatus, allCompleted, todaySigned } = res.result.data
          this.setData({ 
            taskStatus, 
            allTasksCompleted: allCompleted,
            todaySigned: todaySigned || false
          })
        } else {
          this.setMockTaskStatus()
        }
      },
      fail: () => {
        this.setMockTaskStatus()
      }
    })
  },

  // 模拟任务状态
  setMockTaskStatus() {
    this.setData({
      taskStatus: { pinyin: false, char: false, poem: false },
      allTasksCompleted: false,
      todaySigned: false
    })
  },

  // 跳转到任务页面
  goToTask(e) {
    const task = e.currentTarget.dataset.task
    wx.navigateTo({
      url: `/packageTask/task-${task}/task-${task}?grade=${this.data.grade}`
    })
  },

  // 分享
  onShareAppMessage() {
    return {
      title: `每日语文星球 - 初${this.data.grade}`,
      path: `/pages/home/home?grade=${this.data.grade}`
    }
  }
})