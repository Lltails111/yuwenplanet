// app.js
App({
  globalData: {
    openid: '',
    userInfo: null,
    hasUserInfo: false,
    tabBarSelected: 0,
    isGuest: false
  },

  onLaunch() {
    console.log('小程序启动')
    
    // 初始化云开发
    wx.cloud.init({
      env: 'cloud1-8g81n1wm575b3e81',
      traceUser: true
    })
    
    // 启动登录流程
    this.initLogin()
  },

  // 初始化登录
  initLogin() {
    console.log('开始初始化登录')
    
    // 先检查本地缓存
    const cachedOpenid = wx.getStorageSync('openid')
    const cachedUserInfo = wx.getStorageSync('userInfo')
    
    console.log('缓存openid:', cachedOpenid)
    console.log('缓存userInfo:', cachedUserInfo)
    
    if (cachedOpenid && cachedUserInfo) {
      // 已有缓存，直接使用
      console.log('使用缓存数据')
      this.globalData.openid = cachedOpenid
      this.globalData.userInfo = cachedUserInfo
      this.globalData.hasUserInfo = !!(cachedUserInfo.nickName && cachedUserInfo.nickName !== '')
      this.globalData.isGuest = cachedOpenid.startsWith('temp_')
      
      // 游客模式下恢复年级
      if (this.globalData.isGuest && !cachedUserInfo.grade) {
        const guestGrade = wx.getStorageSync('guestGrade')
        if (guestGrade) {
          this.globalData.userInfo.grade = guestGrade
        }
      }
      
      this.checkGradeSelection()
    } else {
      // 无缓存，执行登录
      console.log('无缓存，执行微信登录')
      this.wxLogin()
    }
  },

  // 微信登录获取openid
  wxLogin() {
    console.log('开始微信登录')
    
    wx.login({
      success: (res) => {
        console.log('wx.login成功，code:', res.code)
        
        if (res.code) {
          wx.cloud.callFunction({
            name: 'login',
            data: { code: res.code },
            success: (result) => {
              console.log('云函数login调用成功:', result)
              
              const { openid, isNewUser } = result.result
              console.log('获取到openid:', openid)
              console.log('是否新用户:', isNewUser)
              
              this.globalData.openid = openid
              this.globalData.isGuest = false
              wx.setStorageSync('openid', openid)
              
              // 查询用户信息
              this.loadUserFromDB(openid)
            },
            fail: (err) => {
              console.error('云函数login调用失败:', err)
              this.fallbackLogin()
            }
          })
        } else {
          console.error('wx.login无code')
          this.fallbackLogin()
        }
      },
      fail: (err) => {
        console.error('wx.login失败:', err)
        this.fallbackLogin()
      }
    })
  },

  // 从数据库加载用户信息
  async loadUserFromDB(openid) {
    console.log('从数据库加载用户信息，openid:', openid)
    
    const db = wx.cloud.database()
    
    try {
      const res = await db.collection('users').where({
        _openid: openid
      }).get()
      
      console.log('查询用户结果:', res.data)
      
      if (res.data.length > 0) {
        const user = res.data[0]
        console.log('用户数据:', user)
        
        // 判断是否有完整的用户资料（昵称和头像都不为空）
        const hasProfile = !!(user.nickName && user.nickName !== '' && user.avatarUrl && user.avatarUrl !== '')
        
        const userInfo = {
          nickName: user.nickName || '微信用户',
          avatarUrl: user.avatarUrl || '/images/icons/default-avatar.png',
          grade: user.grade || 0,
          points: user.points || 0,
          hasProfile: hasProfile
        }
        
        this.globalData.userInfo = userInfo
        this.globalData.hasUserInfo = hasProfile
        wx.setStorageSync('userInfo', userInfo)
        
        console.log('用户信息已同步，hasProfile:', hasProfile)
        
        // 检查是否需要授权（没有完整资料）
        if (!hasProfile) {
          console.log('用户资料不完整，显示授权弹窗')
          this.showAuthModal()
        } else {
          console.log('用户资料完整，跳过授权')
          this.checkGradeSelection()
        }
      } else {
        // 新用户，创建记录并弹窗授权
        console.log('用户不存在，创建新用户')
        await this.createNewUser(openid)
      }
    } catch (err) {
      console.error('查询用户失败:', err)
      this.fallbackLogin()
    }
  },

  // 创建新用户
  async createNewUser(openid) {
    console.log('创建新用户，openid:', openid)
    
    const db = wx.cloud.database()
    
    try {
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
      
      console.log('新用户创建成功')
      
      this.globalData.userInfo = {
        nickName: '微信用户',
        avatarUrl: '/images/icons/default-avatar.png',
        grade: 0,
        points: 0,
        hasProfile: false
      }
      this.globalData.hasUserInfo = false
      wx.setStorageSync('userInfo', this.globalData.userInfo)
      
      // 显示授权弹窗
      this.showAuthModal()
    } catch (err) {
      console.error('创建用户失败:', err)
      this.fallbackLogin()
    }
  },

  // 显示授权弹窗
  showAuthModal() {
    // 防止重复显示
    if (this.authModalShowing) {
      console.log('授权弹窗已显示，跳过')
      return
    }
    
    this.authModalShowing = true
    console.log('显示授权弹窗')
    
    // 延迟一下，确保页面加载完成
    setTimeout(() => {
      wx.showModal({
        title: '授权登录',
        content: '为了给您提供更好的学习体验，需要获取您的微信头像和昵称',
        confirmText: '立即授权',
        cancelText: '暂不授权',
        confirmColor: '#ff9f4b',
        success: (res) => {
          this.authModalShowing = false
          console.log('用户选择:', res.confirm ? '立即授权' : '暂不授权')
          
          if (res.confirm) {
            this.getUserProfileAndSave()
          } else {
            // 用户拒绝，使用默认信息
            this.globalData.hasUserInfo = false
            this.checkGradeSelection()
          }
        },
        fail: (err) => {
          console.error('显示弹窗失败:', err)
          this.authModalShowing = false
          this.globalData.hasUserInfo = false
          this.checkGradeSelection()
        }
      })
    }, 500)
  },

  // 获取用户信息并保存
  getUserProfileAndSave() {
    console.log('开始获取用户信息')
    
    wx.getUserProfile({
      desc: '用于完善您的个人资料',
      success: (res) => {
        console.log('获取用户信息成功:', res.userInfo)
        const { nickName, avatarUrl } = res.userInfo
        this.saveUserInfoToDB(nickName, avatarUrl)
      },
      fail: (err) => {
        console.error('获取用户信息失败:', err)
        wx.showToast({
          title: '授权失败，将使用默认信息',
          icon: 'none',
          duration: 2000
        })
        this.globalData.hasUserInfo = false
        this.checkGradeSelection()
      }
    })
  },

  // 保存用户信息到数据库
  async saveUserInfoToDB(nickName, avatarUrl) {
    console.log('开始保存用户信息到数据库:', { nickName, avatarUrl })
    
    const db = wx.cloud.database()
    const openid = this.globalData.openid
    
    if (!openid) {
      console.error('openid不存在，无法保存')
      wx.showToast({ title: '登录状态异常', icon: 'none' })
      return
    }
    
    wx.showLoading({ title: '保存中...', mask: true })
    
    try {
      // 查询用户是否存在
      const res = await db.collection('users').where({
        _openid: openid
      }).get()
      
      console.log('查询到用户记录数:', res.data.length)
      
      if (res.data.length > 0) {
        // 更新现有用户
        await db.collection('users').doc(res.data[0]._id).update({
          data: {
            nickName: nickName,
            avatarUrl: avatarUrl,
            updatedAt: db.serverDate()
          }
        })
        console.log('更新用户信息成功')
      } else {
        // 创建新用户
        await db.collection('users').add({
          data: {
            _openid: openid,
            nickName: nickName,
            avatarUrl: avatarUrl,
            grade: 0,
            points: 0,
            createdAt: db.serverDate(),
            updatedAt: db.serverDate()
          }
        })
        console.log('创建用户成功')
      }
      
      wx.hideLoading()
      
      // 更新全局变量
      const userInfo = {
        nickName: nickName,
        avatarUrl: avatarUrl,
        grade: this.globalData.userInfo?.grade || 0,
        points: this.globalData.userInfo?.points || 0,
        hasProfile: true
      }
      
      this.globalData.userInfo = userInfo
      this.globalData.hasUserInfo = true
      wx.setStorageSync('userInfo', userInfo)
      
      console.log('用户信息保存成功，已更新全局和缓存')
      
      wx.showToast({
        title: '授权成功',
        icon: 'success',
        duration: 1500
      })
      
      // 延迟后跳转到年级选择
      setTimeout(() => {
        this.checkGradeSelection()
      }, 1500)
      
    } catch (err) {
      wx.hideLoading()
      console.error('保存用户信息失败:', err)
      
      wx.showModal({
        title: '保存失败',
        content: err.errMsg || '网络异常，请重试',
        confirmText: '重试',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) {
            this.saveUserInfoToDB(nickName, avatarUrl)
          } else {
            this.checkGradeSelection()
          }
        }
      })
    }
  },

  // 降级登录（网络异常时使用）
  fallbackLogin() {
    console.log('进入降级登录（游客模式）')
    
    const tempId = 'temp_' + Date.now()
    this.globalData.openid = tempId
    this.globalData.isGuest = true
    this.globalData.userInfo = {
      nickName: '游客',
      avatarUrl: '/images/icons/default-avatar.png',
      grade: 0,
      points: 0,
      hasProfile: false
    }
    this.globalData.hasUserInfo = false
    
    wx.setStorageSync('openid', tempId)
    wx.setStorageSync('userInfo', this.globalData.userInfo)
    
    console.log('游客模式登录成功，tempId:', tempId)
    this.checkGradeSelection()
  },

  // 检查年级选择
  checkGradeSelection() {
    const userInfo = this.globalData.userInfo
    const pages = getCurrentPages()
    const currentPage = pages[pages.length - 1]
    const currentRoute = currentPage ? currentPage.route : ''
    
    console.log('检查年级选择，用户信息:', userInfo)
    console.log('当前页面:', currentRoute)
    
    // 如果正在显示授权弹窗，不跳转
    if (this.authModalShowing) {
      console.log('授权弹窗显示中，跳过跳转')
      return
    }
    
    if (userInfo && !userInfo.grade && currentRoute !== 'pages/grade-select/grade-select') {
      console.log('用户未选择年级，跳转到年级选择页')
      setTimeout(() => {
        if (!this.authModalShowing) {
          wx.redirectTo({
            url: '/pages/grade-select/grade-select',
            fail: (err) => {
              console.error('跳转年级选择页失败:', err)
              wx.reLaunch({ url: '/pages/grade-select/grade-select' })
            }
          })
        }
      }, 500)
    } else if (userInfo && userInfo.grade) {
      console.log('用户已有年级:', userInfo.grade)
    }
  },

  // 跳转到首页
  navigateToHomeByGrade(grade) {
    console.log('跳转到首页，年级:', grade)
    wx.reLaunch({
      url: `/pages/home/home?grade=${grade}`
    })
  }
})