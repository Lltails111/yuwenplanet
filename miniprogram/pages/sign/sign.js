// pages/sign/sign.js
const app = getApp()

Page({
  data: {
    backgroundImage: '',
    imageUrls: {},

    petHappyImage: '/images/pet-happy.gif',
    petSadImage: '/images/pet-sad.gif',
    
    petName: '小可爱',
    isHappy: true,
    
    taskStatus: {
      char: false,
      pinyin: false,
      poem: false
    },
    todayPoints: 0,
    userPoints: 0,
    
    foodItems: [
      { id: 'apple', name: '苹果', price: 5, icon: '🍎' },
      { id: 'meat', name: '烤肉', price: 10, icon: '🍖' },
      { id: 'cake', name: '蛋糕', price: 20, icon: '🎂' }
    ],
    
    showHeart: false,
    hearts: [],
    
    isRefreshing: false,
    isGuest: false  // 新增：标识游客模式
  },

  onLoad(options) {
    this.initData()
  },

  onShow() {
    // 每次显示时刷新数据
    this.refreshAllData()
    // 更新 TabBar 高亮
  },

  onPullDownRefresh() {
    this.refreshAllData().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  // 初始化数据
  async initData() {
    // 检查是否游客模式
    const isGuest = app.globalData.isGuest || (app.globalData.openid && app.globalData.openid.startsWith('temp_'))
    this.setData({ isGuest })
    
    // 游客模式提示
    if (isGuest) {
      setTimeout(() => {
        wx.showToast({
          title: '游客模式，积分不保存',
          icon: 'none',
          duration: 2000
        })
      }, 500)
    }
    
    this.initPet()
    await this.refreshAllData()
  },

  // 更新 TabBar 高亮
  updateTabBarSelected() {
    const tabBar = this.selectComponent('#custom-tab-bar')
    if (tabBar && typeof tabBar.updateSelected === 'function') {
      tabBar.updateSelected()
    } else {
      // 延迟重试
      setTimeout(() => {
        const tabBarRetry = this.selectComponent('#custom-tab-bar')
        if (tabBarRetry && typeof tabBarRetry.updateSelected === 'function') {
          tabBarRetry.updateSelected()
        }
      }, 100)
    }
  },

  // 统一刷新所有数据
  async refreshAllData() {
    if (this.data.isRefreshing) return
    
    this.setData({ isRefreshing: true })
    
    try {
      await Promise.all([
        this.loadTaskStatus(),
        this.loadUserPoints()
      ])
      this.checkPetMood()
    } catch (err) {
      console.error('刷新数据失败', err)
    } finally {
      this.setData({ isRefreshing: false })
    }
  },

  // 初始化宠物
  initPet() {
    try {
      const petData = wx.getStorageSync('petData')
      if (petData && petData.name) {
        this.setData({ petName: petData.name })
      } else {
        // 延迟显示命名弹窗，避免与其他弹窗冲突
        setTimeout(() => {
          // 检查是否已经显示过
          const hasShownNameModal = wx.getStorageSync('hasShownNameModal')
          if (!hasShownNameModal) {
            wx.showModal({
              title: '欢迎来到语文星球',
              content: '请给你的吉祥物取个名字吧',
              editable: true,
              placeholderText: '小可爱',
              success: (res) => {
                const name = (res.confirm && res.content) ? res.content : '小可爱'
                this.setData({ petName: name })
                wx.setStorageSync('petData', {
                  name: name,
                  lastFeedDate: ''
                })
                wx.setStorageSync('hasShownNameModal', true)
              }
            })
          }
        }, 1000)
      }
    } catch (err) {
      console.error('初始化宠物失败', err)
    }
  },

  // 检查宠物心情
  checkPetMood() {
    try {
      const petData = wx.getStorageSync('petData')
      if (!petData) return
      
      const today = new Date().toISOString().split('T')[0]
      const isHappy = petData.lastFeedDate === today
      
      if (isHappy !== this.data.isHappy) {
        this.setData({ isHappy })
      }
    } catch (err) {
      console.error('检查宠物心情失败', err)
    }
  },

  // 重命名宠物
  renamePet() {
    // 游客模式处理
    if (this.data.isGuest) {
      wx.showModal({
        title: '提示',
        content: '游客模式下无法使用改名功能，请登录后使用',
        confirmText: '去登录',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) {
            this.goToMyPage()
          }
        }
      })
      return
    }
    
    if (this.data.userPoints < 10) {
      wx.showModal({
        title: '积分不足',
        content: '改名需要消耗10积分，先去完成任务获得积分吧！',
        confirmText: '去挑战',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) {
            this.goToHomePage()
          }
        }
      })
      return
    }
    
    wx.showModal({
      title: '修改名字',
      content: '改名会消耗10积分',
      editable: true,
      placeholderText: this.data.petName,
      success: async (res) => {
        if (res.confirm && res.content && res.content !== this.data.petName) {
          const newName = res.content
          
          try {
            await this.updateUserPoints(-10)
            
            const petData = wx.getStorageSync('petData') || {}
            petData.name = newName
            wx.setStorageSync('petData', petData)
            
            this.setData({ petName: newName })
            
            wx.showToast({
              title: '改名成功',
              icon: 'success'
            })
          } catch (err) {
            console.error('改名失败', err)
            wx.showToast({
              title: '改名失败',
              icon: 'none'
            })
          }
        } else if (res.confirm && res.content === this.data.petName) {
          wx.showToast({
            title: '新名字与旧名字相同',
            icon: 'none'
          })
        }
      }
    })
  },

  // 购买食物
  buyFood(e) {
    const item = e.currentTarget.dataset.item
    if (!item) return
    
    // 游客模式处理
    if (this.data.isGuest) {
      wx.showModal({
        title: '提示',
        content: '游客模式下无法使用喂食功能，请登录后使用',
        confirmText: '去登录',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) {
            this.goToMyPage()
          }
        }
      })
      return
    }
    
    if (this.data.userPoints < item.price) {
      wx.showModal({
        title: '积分不足',
        content: `购买${item.name}需要${item.price}积分，先去完成任务吧！`,
        confirmText: '去挑战',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) {
            this.goToHomePage()
          }
        }
      })
      return
    }
    
    wx.showModal({
      title: '确认购买',
      content: `确定花费${item.price}积分购买${item.name}吗？`,
      success: async (res) => {
        if (res.confirm) {
          try {
            await this.updateUserPoints(-item.price)
            this.feedPet(item)
          } catch (err) {
            console.error('购买失败', err)
            wx.showToast({
              title: '购买失败',
              icon: 'none'
            })
          }
        }
      }
    })
  },

  // 喂食宠物
  feedPet(item) {
    const today = new Date().toISOString().split('T')[0]
    const petData = wx.getStorageSync('petData') || {}
    petData.lastFeedDate = today
    wx.setStorageSync('petData', petData)
    
    this.setData({ isHappy: true })
    this.showHeartAnimation(item.id)
    
    // 重新加载积分
    this.loadUserPoints()
    
    wx.showToast({
      title: `喂食成功！${item.name}真好吃`,
      icon: 'success'
    })
  },

  // 显示爱心动画
  showHeartAnimation(foodId) {
    const heartCount = { apple: 1, meat: 2, cake: 3 }[foodId] || 1
    const hearts = []
    
    for (let i = 0; i < heartCount; i++) {
      hearts.push({
        id: Date.now() + i,
        left: (Math.random() * 100) - 50,
        delay: i * 0.1
      })
    }
    
    this.setData({ hearts, showHeart: true })
    
    setTimeout(() => {
      this.setData({ showHeart: false, hearts: [] })
    }, 1000)
  },

  // 加载任务状态
  async loadTaskStatus() {
    const openid = app.globalData.openid
    const grade = app.globalData.userInfo?.grade || 1
    
    if (!openid) {
      this.setMockTaskStatus()
      return
    }
    
    try {
      const res = await wx.cloud.callFunction({
        name: 'checkTaskComplete',
        data: { 
          grade: grade,
          timestamp: Date.now()
        }
      })
      
      if (res.result && res.result.code === 200) {
        const taskStatus = res.result.data?.taskStatus || { char: false, pinyin: false, poem: false }
        this.setData({ taskStatus })
        this.calculateTodayPoints(taskStatus)
      } else {
        this.setMockTaskStatus()
      }
    } catch (err) {
      console.error('加载任务状态失败', err)
      this.setMockTaskStatus()
    }
  },

  // 设置模拟任务状态
  setMockTaskStatus() {
    this.setData({
      taskStatus: { char: false, pinyin: false, poem: false },
      todayPoints: 0
    })
  },

  // 计算今日积分
  calculateTodayPoints(taskStatus) {
    let points = 0
    if (taskStatus.char) points += 10
    if (taskStatus.pinyin) points += 10
    if (taskStatus.poem) points += 10
    this.setData({ todayPoints: points })
    
    // 重新加载用户总积分
    this.loadUserPoints()
  },

  // 加载用户积分
  async loadUserPoints() {
    const openid = app.globalData.openid
    const isGuest = this.data.isGuest
    
    // 游客模式：使用本地存储
    if (isGuest) {
      const points = wx.getStorageSync('guestPoints') || 0
      this.setData({ userPoints: points })
      return
    }
    
    // 正常模式：从数据库获取
    try {
      const db = wx.cloud.database()
      const res = await db.collection('users').where({
        _openid: openid
      }).get()
      
      let points = 0
      if (res.data.length > 0) {
        points = res.data[0].points || 0
      } else {
        // 用户不存在，创建新用户
        const defaultPoints = 0
        await db.collection('users').add({
          data: {
            _openid: openid,
            points: defaultPoints,
            grade: app.globalData.userInfo?.grade || 1,
            createdAt: db.serverDate()
          }
        })
        points = defaultPoints
      }
      
      this.setData({ userPoints: points })
      
      // 同步到全局和本地存储
      if (app.globalData.userInfo) {
        app.globalData.userInfo.points = points
      }
      wx.setStorageSync('userPoints', points)
      
    } catch (err) {
      console.error('获取积分失败', err)
      const points = wx.getStorageSync('userPoints') || 0
      this.setData({ userPoints: points })
    }
  },

  // 更新用户积分
  async updateUserPoints(change) {
    const newPoints = Math.max(0, this.data.userPoints + change)
    this.setData({ userPoints: newPoints })
    
    const isGuest = this.data.isGuest
    
    if (isGuest) {
      // 游客模式：只存本地
      wx.setStorageSync('guestPoints', newPoints)
      return Promise.resolve()
    }
    
    // 正常模式：同步到数据库
    wx.setStorageSync('userPoints', newPoints)
    
    if (app.globalData.userInfo) {
      app.globalData.userInfo.points = newPoints
    }
    
    const openid = app.globalData.openid
    if (openid && !openid.startsWith('temp_')) {
      try {
        const db = wx.cloud.database()
        const res = await db.collection('users').where({
          _openid: openid
        }).get()
        
        if (res.data.length > 0) {
          await db.collection('users').doc(res.data[0]._id).update({
            data: { points: newPoints }
          })
        } else {
          await db.collection('users').add({
            data: {
              _openid: openid,
              points: newPoints,
              grade: app.globalData.userInfo?.grade || 1,
              createdAt: db.serverDate()
            }
          })
        }
        return Promise.resolve()
      } catch (err) {
        console.error('同步积分到数据库失败', err)
        return Promise.reject(err)
      }
    }
    return Promise.resolve()
  },

  // 跳转到任务页面
  goToTask(e) {
    const task = e.currentTarget.dataset.task
    if (!task) return
    
    const grade = app.globalData.userInfo?.grade || 1
    
    // 映射任务类型到正确的路径
    const taskPath = {
      char: '/packageTask/task-char/task-char',
      pinyin: '/packageTask/task-pinyin/task-pinyin',
      poem: '/packageTask/task-poem/task-poem'
    }
    
    const path = taskPath[task]
    if (!path) {
      console.error('无效的任务类型:', task)
      wx.showToast({
        title: '任务不存在',
        icon: 'none'
      })
      return
    }
    
    wx.navigateTo({
      url: `${path}?grade=${grade}`,
      fail: (err) => {
        console.error('跳转失败', err)
        wx.showToast({
          title: '页面加载失败',
          icon: 'none'
        })
      }
    })
  },

  // 跳转到首页
  goToHomePage() {
    wx.switchTab({
      url: '/pages/home/home',
      fail: (err) => {
        console.error('跳转失败', err)
        wx.reLaunch({ url: '/pages/home/home' })
      }
    })
  },

  // 跳转到我的页面
  goToMyPage() {
    wx.switchTab({
      url: '/pages/my/my',
      fail: (err) => {
        console.error('跳转失败', err)
        wx.reLaunch({ url: '/pages/my/my' })
      }
    })
  },

  // 分享给好友
  onShareAppMessage() {
    return {
      title: `我在语文星球养了一只${this.data.petName}，快来一起玩吧！`,
      path: '/pages/sign/sign',
      imageUrl: ''
    }
  },

  // 分享到朋友圈
  onShareTimeline() {
    return {
      title: `语文星球 - 和${this.data.petName}一起学语文`,
      query: ''
    }
  }
})